/** Small decoded images + a bounded window; low-memory devices prefetch less. */
export function imageOverscan(): number {
  if(typeof navigator==='undefined')return 300;
  const memory=(navigator as Navigator & {deviceMemory?:number}).deviceMemory;
  return memory!==undefined&&memory<=2?240:600;
}
