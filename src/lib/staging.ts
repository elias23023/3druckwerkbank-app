/** Die Vorschau belässt alte Fotos in ihren Einträgen, auch wenn sie mit dem Server verbunden ist. */
export function allowPhotoMove(hostname: string) {
  return hostname.toLowerCase().replace(/\.$/, '') !== 'antiquewhite-falcon-428175.hostingersite.com';
}
