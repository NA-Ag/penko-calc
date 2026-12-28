import {memo,type ReactNode} from 'react'
import {apply,hidePanel,record} from '../calc/book'
import {app,narrow,sheet,useApp,type Section} from '../calc/state'
import {library} from '../dialogs/files'
import {outputLabel,reportOutput,visualDialog} from '../dialogs/visual'
import {Icon} from '../icons'
import {t,useLanguage} from '../language'
import {DataPanel} from '../panels/Data'
import {FindPanel} from '../panels/Find'
import {FormulasPanel} from '../panels/Formulas'
import {HomePanel} from '../panels/Home'
import {InsertPanel} from '../panels/Insert'
import {LayoutPanel} from '../panels/Layout'
import {ReviewPanel} from '../panels/Review'
import {ViewPanel} from '../panels/View'
import {Studio} from '../studio'
import {Act} from './actions'
import {sections} from './sections'
import {Button,usePresence} from './ui'

function ScriptPanel(){
 useApp()
 return <>
  {narrow()&&<Act run={()=>{if(!app.recording)hidePanel();record()}}>{app.recording?t('■ Stop','■ Parar'):t('● Record','● Grabar')}</Act>}
  <Act primary run={visualDialog}>Penko Script Visual</Act>
  <Studio source={app.script} onEdit={v=>{app.script=v}} save={v=>library('script',v)} output={reportOutput} outputLabel={outputLabel} revision={()=>app.revision}
   snapshot={()=>({active:app.active,styles:sheet().styles,tables:sheet().tables,sheets:app.sheets.map(s=>({name:s.name,iteration:s.iteration,merges:s.merges,styles:s.styles,tables:s.tables,cells:s.grid.cells}))})}
   commit={r=>{if(apply(r.writes,r.styles,r.chart?{chart:r.chart}:{})===false)throw Error('#VALUE!')}}/>
 </>
}
const bodies:Record<Section,()=>ReactNode>={home:HomePanel,insert:InsertPanel,layout:LayoutPanel,formulas:FormulasPanel,data:DataPanel,review:ReviewPanel,find:FindPanel,view:ViewPanel,script:ScriptPanel}
/** Only draws again when the cell, the workbook or the language changes, not while a range is dragged. */
const PanelContents=memo(function PanelContents({section}:{section:Section;stamp:number;narrow:boolean}){
 useLanguage()
 const Body=bodies[section]
 return <>
  <div className="head">
   {section!=='script'&&<Icon name={section}/>}
   <strong>{section==='script'?'Penko Script':sections().find(s=>s.id===section)!.name}</strong>
   <Button aria-label={t('Close','Cerrar')} onClick={hidePanel}>×</Button>
  </div>
  <div className="body"><Body/></div>
 </>
})
/** The right side panel. It slides open and shut, and keeps its contents until it has closed. */
export function Panel(){
 const {section,lastSection,panelStamp,opens,focus}=useApp(),present=usePresence(!!section),open=!!section&&!focus,shown=section||lastSection
 return <div className="slide" data-open={open}><div>
  <aside id="panel" className={shown} hidden={!present} inert={!open}>{present&&<PanelContents key={shown+opens} section={shown} stamp={panelStamp} narrow={narrow()}/>}</aside>
 </div></div>
}
