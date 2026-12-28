import {Fragment} from 'react'
import {apply,begin,formatSelection,openDialog,select,switchTo,togglePanel,updateSheet} from '../calc/book'
import {app,grid,key,range,selected,sheet} from '../calc/state'
import {dom} from '../calc/viewport'
import {Act,Leave} from '../components/actions'
import {Field,useDraft} from '../components/ui'
import {point} from '../core/engine'
import {limits} from '../core/language'
import {diagnostic,formulaGaps} from '../core/review'
import {compareBook,editLog} from '../dialogs/analysis'
import {library} from '../dialogs/files'
import {dependencyMap} from '../dialogs/formulas'
import {t} from '../language'

function checkPatterns(){
 const gaps=formulaGaps(grid())
 openDialog({title:t('Check formula patterns','Revisar patrones de fórmulas'),text:t('Up to 100 cells that differ from the formulas on either side. Exceptions may be intentional.','Hasta 100 celdas que difieren de las fórmulas vecinas. Las excepciones pueden ser intencionales.'),body:<>
  {gaps.map(({id,expected,actual})=><Fragment key={id}><Leave run={()=>select(...point(id))}>{id+' · '+(actual||t('Blank','Vacía'))}</Leave><p>{t('Expected pattern','Patrón esperado')+' · '+expected}</p></Fragment>)}
  {!gaps.length&&<p>{t('No breaks found.','No se detectaron interrupciones.')}</p>}
 </>})
}
function errorsOf(sheets:number[]){
 const found:{sheet:number;id:string;code:string;message:string}[]=[]
 for(const i of sheets)for(const [id,raw] of app.sheets[i].grid.cells){
  if(!raw.startsWith('='))continue
  const issue=diagnostic(app.sheets[i].grid,id,t)
  if(issue)found.push({sheet:i,id,...issue})
  if(found.length===100)return found
 }
 return found
}
function scanWorkbook(){
 const found=errorsOf([...app.sheets.keys()])
 openDialog({title:t('Workbook errors','Errores del libro'),text:t('First 100 formula errors across all sheets.','Primeros 100 errores de fórmulas en todas las hojas.'),body:<>
  {found.map(({sheet,id,code,message},i)=><Fragment key={i}><Leave run={()=>{switchTo(sheet);select(...point(id))}}>{app.sheets[sheet].name+' · '+id+' '+code}</Leave><p>{message}</p></Fragment>)}
  {!found.length&&<p>{t('No formula errors found.','No se encontraron errores de fórmulas.')}</p>}
 </>})
}
function scanSheet(){
 const found=errorsOf([app.active])
 openDialog({title:t('Formula check','Revisión de fórmulas'),body:<>
  {found.map(({id,code,message})=><Fragment key={id}><Leave run={()=>select(...point(id))}>{id+' '+code}</Leave><p>{message}</p></Fragment>)}
  <p>{t('Errors shown · ','Errores mostrados · ')+found.length+(found.length===100?'+':'')}</p>
 </>})
}
export function ReviewPanel(){
 const {protection}=sheet(),[note,setNote]=useDraft(sheet().styles.get(key())?.note||''),issue=diagnostic(grid(),key(),t)
 return <>
  <h3>{t('Sheet protection','Protección de hoja')}</h3>
  {protection?<>
   <p>{protection===true?t('All cells protected','Todas las celdas protegidas'):t('Editable area · ','Área editable · ')+protection}</p>
   <Act run={()=>updateSheet({protection:false},'unprotect')}>{t('Unprotect sheet','Desproteger hoja')}</Act>
  </>:<>
   <p>{t('Prevent accidental edits. Anyone can turn this off. Existing cell locks still apply.','Evita cambios accidentales. Cualquiera puede desactivarla. Se mantienen los bloqueos de celdas.')}</p>
   <Act run={()=>updateSheet({protection:true})}>{t('Protect sheet','Proteger hoja')}</Act>
   <Act run={()=>{limits(range());updateSheet({protection:range()})}}>{t('Allow edits only in selection','Permitir cambios solo en la selección')}</Act>
  </>}
  <h3>{t('Cell editing','Edición de celdas')}</h3>
  <Act run={()=>formatSelection({locked:true})}>{t('Lock selection','Bloquear selección')}</Act>
  <Act run={()=>apply([],new Map(selected().map(id=>[id,{...sheet().styles.get(id),locked:false}])),{},'unlock')}>{t('Unlock selection','Desbloquear selección')}</Act>
  <h3>{t('Audit','Auditoría')}</h3>
  <Act run={dependencyMap}>{t('Dependency map','Mapa de dependencias')}</Act>
  <Act run={compareBook}>{t('Compare workbook','Comparar libro')}</Act>
  <h3>{t('Cell note','Nota de celda')+' · '+key()}</h3>
  <Field label={t('Note','Nota')} maxLength={1000} value={note} onChange={setNote}/>
  <Act run={()=>formatSelection({note})}>{t('Apply','Aplicar')}</Act>
  <h3>{t('Check formulas','Verificar fórmulas')}</h3>
  {issue&&<>
   <p>{key()+' · '+issue.code+' '+issue.message}</p>
   <Act run={()=>begin(dom.raw.value)}>{t('Edit formula','Editar fórmula')}</Act>
   <Act run={()=>togglePanel('formulas')}>{t('Trace references','Rastrear referencias')}</Act>
  </>}
  <Act run={checkPatterns}>{t('Check formula patterns','Revisar patrones de fórmulas')}</Act>
  <Act run={scanWorkbook}>{t('Scan workbook','Revisar libro')}</Act>
  <Act run={scanSheet}>{t('Scan sheet','Revisar hoja')}</Act>
  <Act run={editLog}>{t('Edit history','Historial de cambios')}</Act>
  <h3>{t('Recent edits','Cambios recientes')}</h3>
  {app.undo.slice(-8).reverse().map((c,i)=><p key={i}>{app.sheets[c.active].name+' · '+(c.changes[0]?.[0]||c.formats[0]?.[0]||'●')+' × '+(c.changes.length+c.formats.length+c.metadata.length)}</p>)}
  <Act run={()=>library('book','',true)}>{t('Saved versions','Versiones guardadas')}</Act>
 </>
}
