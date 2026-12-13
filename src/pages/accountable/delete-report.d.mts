export function deleteReportFilesFirst(id:string, steps:{
  check:()=>Promise<unknown>; entries:()=>Promise<{id:string}[]>;
  clear:(id:string)=>Promise<void>; finish:()=>Promise<unknown>;
}):Promise<void>
