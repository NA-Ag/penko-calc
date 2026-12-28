import {select,updateSheet} from '../calc/book'
import {app,grid,sheet} from '../calc/state'
import {fitColumns,lineTools,mergeSelection,resizeAxis,unmergeSelection} from '../calc/tools'
import {Act} from '../components/actions'
import {Field,useDraft} from '../components/ui'
import {csvOut} from '../core/files'
import {download} from '../core/workbook'
import {warning} from '../dialogs/files'
import {printReport,writerReport} from '../dialogs/print'
import {t} from '../language'
import {Actions,rangeLabel} from './parts'

function Size({horizontal,id,size,label}:{horizontal:boolean;id:number;size:number;label:string}){
 const [value,setValue]=useDraft(String(size))
 return <><Field label={label} type="number" value={value} onChange={setValue}/><Act run={()=>resizeAxis(horizontal,id,+value||size)}>{label}</Act></>
}
export function LayoutPanel(){
 const {widths,heights}=sheet(),panes:['freezeRow'|'freezeCol',string][]=[['freezeRow',t('First row','Primera fila')],['freezeCol',t('First column','Primera columna')]]
 return <>
  <h3>{t('Rows and columns','Filas y columnas')+' · '+rangeLabel()}</h3>
  {lineTools().map(([label,run])=><Act key={label} run={run}>{label}</Act>)}
  <h3>{t('Merge cells','Combinar celdas')}</h3>
  <Actions><Act run={mergeSelection}>{t('Merge selection','Combinar selección')}</Act><Act run={unmergeSelection}>{t('Unmerge','Separar celdas')}</Act></Actions>
  <h3>{t('Freeze panes','Inmovilizar paneles')}</h3>
  {panes.map(([pane,name])=><Act key={pane} aria-pressed={!!sheet()[pane]} run={()=>{updateSheet({[pane]:!sheet()[pane]});select(app.x,app.y,true)}}>{name}</Act>)}
  <h3>{t('Dimensions','Dimensiones')}</h3>
  <Act run={()=>fitColumns()}>{t('AutoFit columns','Autoajustar columnas')}</Act>
  <Size horizontal id={app.x} size={widths?.[app.x]??120} label={t('Column width','Ancho de columna')}/>
  <Size horizontal={false} id={app.y} size={heights?.[app.y]??29} label={t('Row height','Altura de fila')}/>
  <Act run={()=>updateSheet({widths:{},heights:{}})}>{t('Reset all sizes','Restablecer tamaños')}</Act>
  <h3>{t('Selection','Selección')+' · '+rangeLabel()}</h3>
  <p>{t('Select cells to print or send to Writer. A single cell exports the used area.','Selecciona celdas para imprimir o enviar a Writer. Con una celda se exporta el área usada.')}</p>
  <Act run={printReport}>{t('Print / PDF','Imprimir / PDF')}</Act>
  <Act run={writerReport}>Penko Writer · HTML</Act>
  <Act run={()=>download(app.title+'.csv',new Blob([csvOut(grid())]))}>{'CSV · '+t('Mail merge','Correspondencia')}</Act>
  <p>{warning()}</p>
 </>
}
