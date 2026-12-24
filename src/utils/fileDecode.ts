export type UploadedFileKind = 'image' | 'psd' | 'ccut' | 'font' | 'unsupported';

const IMAGE_EXTS = ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.avif', '.ico', '.svg'];
const FONT_EXTS = ['.ttf', '.otf', '.woff', '.woff2'];

export function classifyUploadedFile(file: File): UploadedFileKind {
  const name = (file.name || '').toLowerCase();
  const type = (file.type || '').toLowerCase();

  if (name.endsWith('.psd') || type === 'image/vnd.adobe.photoshop' || type === 'application/photoshop') {
    return 'psd';
  }
  if (name.endsWith('.ccut') || name.endsWith('.json') || type === 'application/json') {
    return 'ccut';
  }
  if (FONT_EXTS.some((ext) => name.endsWith(ext)) || type.startsWith('font/')) {
    return 'font';
  }
  if (type.startsWith('image/') || IMAGE_EXTS.some((ext) => name.endsWith(ext))) {
    return 'image';
  }
  return 'unsupported';
}

function patchSvgDimensions(svgText: string): string {
  let out = svgText.trim();
  if (!/<svg[\s>]/i.test(out)) return out;
  out = out.replace(/<svg\b([^>]*)>/i, (match, attrs: string) => {
    let next = attrs;
    if (!/\bxmlns\s*=/i.test(next)) {
      next += ' xmlns="http://www.w3.org/2000/svg"';
    }
    const hasW = /\bwidth\s*=\s*["'][^"']+["']/i.test(next);
    const hasH = /\bheight\s*=\s*["'][^"']+["']/i.test(next);
    if (!hasW || !hasH) {
      const vb = /\bviewBox\s*=\s*["']([^"']+)["']/i.exec(next);
      let w = 800;
      let h = 600;
      if (vb) {
        const parts = vb[1].trim().split(/[\s,]+/).map(Number);
        if (parts.length === 4 && parts[2] > 0 && parts[3] > 0) {
          w = Math.round(parts[2]);
          h = Math.round(parts[3]);
        }
      }
      if (!hasW) next += ` width="${w}"`;
      if (!hasH) next += ` height="${h}"`;
    }
    return `<svg${next}>`;
  });
  return out;
}

function loadImgFromSrc(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      if (typeof img.decode === 'function') {
        img.decode().catch(() => {}).finally(() => resolve(img));
      } else {
        resolve(img);
      }
    };
    img.onerror = () => reject(new Error('이미지를 디코딩할 수 없습니다.'));
    img.src = src;
  });
}

function readAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('파일 읽기에 실패했습니다.'));
    };
    reader.onerror = () => reject(new Error('파일 읽기에 실패했습니다.'));
    reader.readAsDataURL(blob);
  });
}

export async function decodeImageFile(file: File | Blob): Promise<HTMLImageElement> {
  const name = file instanceof File ? file.name.toLowerCase() : '';
  const type = (file.type || '').toLowerCase();
  const isSvg = type === 'image/svg+xml' || name.endsWith('.svg');

  let blob: Blob = file;
  if (isSvg) {
    const rawText = await file.text();
    const patched = patchSvgDimensions(rawText);
    blob = new Blob([patched], { type: 'image/svg+xml;charset=utf-8' });
  }

  const objUrl = URL.createObjectURL(blob);
  try {
    return await loadImgFromSrc(objUrl);
  } catch {
    try {
      const dataUrl = await readAsDataUrl(blob);
      return await loadImgFromSrc(dataUrl);
    } catch {
      throw new Error('지원되지 않거나 손상된 이미지 파일입니다.');
    }
  } finally {
    URL.revokeObjectURL(objUrl);
  }
}
