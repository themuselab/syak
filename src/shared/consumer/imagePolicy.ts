/** Small decoded images + a bounded window; low-memory devices prefetch less. */
export function imageOverscan(): number {
  if(typeof window==='undefined'||typeof navigator==='undefined')return 300;
  const memory=(navigator as Navigator & {deviceMemory?:number}).deviceMemory;
  const save=(navigator as Navigator & {connection?:{saveData?:boolean}}).connection?.saveData;
  return save||(memory!==undefined&&memory<=2)?240:Math.min(1100,Math.max(600,window.innerHeight));
}
