import {execute} from './language.js'
import {Grid,link} from './engine.js'
let runner,start,working
onmessage=({data})=>{
 try{
  if(data.source!==undefined){
   start=performance.now()
   const sheets=data.sheets.map(s=>({name:s.name,iteration:s.iteration,merges:s.merges,styles:s.styles,tables:s.tables,grid:new Grid(s.cells)}))
   link(sheets)
   runner=execute(data.source,sheets[data.active].grid,{tables:data.tables,styles:data.styles,trace:true,inspect:g=>working=g})
  }
  for(;;){
   const {value,done}=runner.next()
   if(done){postMessage({done,value,ms:performance.now()-start});runner=null;break}
   if(data.step||data.breaks.includes(value.line)){const watch=(data.watch||[]).slice(0,10).map(id=>[id,working.show(id)])
    postMessage({done,value:{...value,watch}});break}
  }
 }catch(e){postMessage({error:e.message,line:e.line,col:e.col,destination:e.destination})}
}
