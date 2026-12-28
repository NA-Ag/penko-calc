import {Grid,link} from './core/engine'
import type {GridSheet,Iteration,Tables,Value} from './core/types'

/** The workbook, an edit to it, or a list of cells to calculate. */
export interface CalculateRequest{
 active:number;version?:number;keys?:string[];patch?:[string,string][]
 sheets?:{name:string;iteration?:Iteration|null;tables?:Tables;cells:Map<string,string>}[]
}
export interface CalculateReply{version?:number;results:[string,Value][]}

let sheets:GridSheet[]=[]
onmessage=({data}:MessageEvent<CalculateRequest>)=>{
 if(data.sheets){sheets=data.sheets.map(s=>({name:s.name,iteration:s.iteration,tables:s.tables,grid:new Grid(s.cells)}));link(sheets)}
 const g=sheets[data.active].grid
 if(data.patch){for(const [key,value] of data.patch)g.set(key,value);return}
 const reply:CalculateReply={version:data.version,results:(data.keys||[]).map(id=>[id,g.show(id)])}
 postMessage(reply)
}
