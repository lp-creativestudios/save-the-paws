let cachedSoftwareGl: boolean | null = null;

/**
 * Detects software WebGL renderers (SwiftShader/llvmpipe) once per page load
 * so multiple 3D stages do not allocate throwaway WebGL contexts on every mount.
 */
export function detectSoftwareGl(): boolean {
  if (cachedSoftwareGl !== null) {
    return cachedSoftwareGl;
  }
  try {
    const testCanvas = document.createElement('canvas');
    const gl = testCanvas.getContext('webgl2') || testCanvas.getContext('webgl');
    if (!gl) {
      cachedSoftwareGl = true;
      return true;
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    cachedSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return cachedSoftwareGl;
  } catch {
    cachedSoftwareGl = true;
    return true;
  }
}
