import {Fragment} from 'react'
import {apply,formatSelection} from '../calc/book'
import {key,narrow,range,selected,sheet} from '../calc/state'
import {fillRange,setBorders,wrapSelection} from '../calc/tools'
import {Act,WorkbookName} from '../components/actions'
import type {Align,CellStyle,NumberFormat} from '../core/types'
import {t} from '../language'
import {Actions,rangeLabel} from './parts'

const colors=['#192e43','#08765d','#2b65bd','#bc3950','#ffce58','#ccf2e5','#ffe2de','#ffffff']
export function HomePanel(){
 const style=sheet().styles.get(key())||{}
 const text:['bold'|'italic'|'underline',string][]=[['bold',t('Bold','Negrita')],['italic',t('Italic','Cursiva')],['underline',t('Underline','Subrayado')]]
 const aligns:[Align,string][]=[['left',t('Left','Izquierda')],['center',t('Center','Centro')],['right',t('Right','Derecha')]]
 const paints:['color'|'bg',string][]=[['color',t('Text colour','Color del texto')],['bg',t('Fill','Relleno')]]
 const formats:[NumberFormat|'',string][]=[['',t('General','General')],['integer',t('Integer','Entero')],['decimal','0.00'],['percent','%'],['currency','$'],['euro','€'],['sterling','£'],['date',t('Date','Fecha')],['time',t('Time','Hora')],['datetime',t('Date and time','Fecha y hora')]]
 return <>
  {!narrow()&&<><h3>{t('Workbook title','Título del libro')}</h3><WorkbookName/></>}
  <h3>{t('Fill values and formulas','Rellenar valores y fórmulas')}</h3>
  <Actions>
   <Act title="Ctrl+D" run={()=>fillRange(true)}>{t('↓ Down','↓ Abajo')}</Act>
   <Act title="Ctrl+R" run={()=>fillRange(false)}>{t('→ Right','→ Derecha')}</Act>
  </Actions>
  <h3>{t('Text','Texto')+' · '+rangeLabel()}</h3>
  <Actions>{text.map(([prop,name])=><Act key={prop} aria-pressed={!!style[prop]} run={()=>formatSelection({[prop]:!style[prop]},prop==='bold'?'BOLD '+range()+(style.bold?' OFF':''):'')}>{name}</Act>)}</Actions>
  <Actions className="sizes">{[9,10,11,12,14,16,18,20,24,28,36].map(size=><Act key={size} aria-pressed={style.size===size} run={()=>formatSelection({size})}>{size}</Act>)}</Actions>
  <h3>{t('Alignment','Alineación')}</h3>
  <Actions>{aligns.map(([align,name])=><Act key={align} aria-pressed={style.align===align} run={()=>formatSelection({align})}>{name}</Act>)}</Actions>
  <h3>{t('Borders','Bordes')}</h3>
  <Actions className="numberFormats"><Act run={()=>setBorders('all')}>{t('All','Todos')}</Act><Act run={()=>setBorders('outside')}>{t('Outside','Contorno')}</Act><Act run={()=>setBorders('top')}>{t('Top','Superior')}</Act><Act run={()=>setBorders('bottom')}>{t('Bottom','Inferior')}</Act><Act run={()=>setBorders('none')}>{t('None','Ninguno')}</Act></Actions>
  <Act aria-pressed={!!style.wrap} run={()=>wrapSelection(!style.wrap)}>{t('Wrap text','Ajustar texto')}</Act>
  {paints.map(([prop,name])=><Fragment key={prop}>
   <h3>{name}</h3>
   <Actions>{colors.map(color=><Act key={color} className="swatch" style={{background:color}} aria-label={name+' '+color} run={()=>formatSelection({[prop]:color} as CellStyle,(prop==='bg'?'FILL ':'COLOR ')+range()+' '+color)}/>)}</Actions>
  </Fragment>)}
  <h3>{t('Number','Número')}</h3>
  <Actions className="numberFormats">{formats.map(([format,name])=><Act key={format} aria-pressed={(style.format||'')===format} run={()=>formatSelection({format:format||null},'FORMAT '+range()+' '+(format||'general').toUpperCase())}>{name}</Act>)}</Actions>
  <Act run={()=>apply([],new Map(selected().map(id=>[id,{}])))}>{t('Clear cell settings','Quitar ajustes de celda')}</Act>
 </>
}
