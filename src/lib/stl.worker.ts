import { checkStlSize, readStl, StlError, type StlInfo, type StlMesh } from './stl';
import { drawStl, StlRenderError, type StlFrame, type StlView } from './stlBild';

export type StlRequest = { file: File } | { view: StlView; width: number; height: number };
export type StlResponse = { info: StlInfo } | { error: string } | StlFrame;

// One worker per open preview. Geometry never crosses the boundary or enters the project store.
let mesh: StlMesh | undefined;
self.onmessage = async ({ data }: MessageEvent<StlRequest>) => {
  try {
    if ('file' in data) {
      checkStlSize(data.file.size);
      mesh = readStl(await data.file.arrayBuffer());
      self.postMessage({ info: mesh.info });
    } else if (mesh) {
      const frame = drawStl(mesh, data.view, data.width, data.height);
      self.postMessage(frame, { transfer: [frame.pixels.buffer] });
    }
  } catch (error) {
    const text = error instanceof StlError || error instanceof StlRenderError
      ? error.message : 'Das Gerät konnte die Datei nicht anzeigen. Bitte wähle eine kleinere STL-Datei.';
    self.postMessage({ error: text });
  }
};
