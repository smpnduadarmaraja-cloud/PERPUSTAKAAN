// In-memory session token storage (never persisted to localStorage/sessionStorage)
let authToken: string | null = null;
let onUnauthorizedCallback: (() => void) | null = null;

export function setAuthToken(token: string | null): void {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorizedCallback = handler;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    skipAuth?: boolean;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (!options.skipAuth && authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  const response = await fetch(path, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  if (response.status === 401 && !options.skipAuth) {
    authToken = null;
    if (onUnauthorizedCallback) onUnauthorizedCallback();
  }

  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await response.json() : null;

  if (!response.ok) {
    const message =
      (data && typeof data.error === 'string' && data.error) ||
      `Permintaan gagal (kode ${response.status}).`;
    throw new ApiError(message, response.status);
  }

  return data as T;
}

export async function apiDownload(path: string, fallbackFilename: string): Promise<void> {
  const headers: Record<string, string> = {};
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }
  const response = await fetch(path, { headers });
  if (response.status === 401) {
    authToken = null;
    if (onUnauthorizedCallback) onUnauthorizedCallback();
    throw new ApiError('Sesi berakhir. Silakan masuk kembali.', 401);
  }
  if (!response.ok) {
    let msg = 'Gagal mengunduh berkas.';
    try {
      const errJson = await response.json();
      if (errJson?.error) msg = errJson.error;
    } catch {
      // ignore
    }
    throw new ApiError(msg, response.status);
  }

  const disposition = response.headers.get('content-disposition') || '';
  const match = /filename="([^"]+)"/.exec(disposition);
  const filename = match ? match[1] : fallbackFilename;

  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Compresses & converts a selected image File to a JPEG/PNG/WebP data URL
 * so mobile camera photos easily fit under the 2 MB upload limit.
 */
export async function uploadImageFile(
  file: File,
  prefix: 'cover' | 'logo' | 'member'
): Promise<string> {
  const allowed = ['image/jpeg', 'image/png', 'image/webp'];
  if (!allowed.includes(file.type)) {
    throw new Error('Format file harus JPG, PNG, atau WebP.');
  }

  const maxDim = prefix === 'logo' ? 512 : 900;
  const dataUrl = await resizeImageToDataUrl(file, maxDim, file.type === 'image/png' ? 'image/png' : 'image/jpeg');

  const res = await apiRequest<{ url: string }>('/api/upload', {
    method: 'POST',
    body: { data_url: dataUrl, prefix },
  });
  return res.url;
}

function resizeImageToDataUrl(file: File, maxDim: number, outMime: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('File gambar tidak dapat diproses.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas tidak tersedia.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const result = canvas.toDataURL(outMime, 0.86);
        resolve(result);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
