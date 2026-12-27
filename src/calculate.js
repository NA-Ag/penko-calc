import {Grid,link} from './engine.js'
let sheets=[]
onmessage=({data})=>{
 if(data.sheets){sheets=data.sheets.map(s=>({name:s.name,iteration:s.iteration,tables:s.tables,grid:new Grid(s.cells)}));link(sheets)}
 const g=sheets[data.active].grid
 if(data.patch){for(const [key,value] of data.patch)g.set(key,value);return}
 postMessage({version:data.version,results:data.keys.map(id=>[id,g.show(id)])})
}
