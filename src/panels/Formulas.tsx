import {useEffect} from 'react'
import {begin,select,switchTo} from '../calc/book'
import {app,grid,key,range} from '../calc/state'
import {goTo} from '../calc/tools'
import {Act} from '../components/actions'
import {Field,useDraft} from '../components/ui'
import {column,functions,point,rows} from '../core/engine'
import {limits} from '../core/language'
import {catalogDialog,formulaDialog,iterationDialog} from '../dialogs/formulas'
import {t} from '../language'
import {Actions} from './parts'

function insertFunction(name:string){
 const [l,top,r,b]=limits(range())
 if(l===r&&top===b)return begin('='+name+'(')
 if(b===rows||grid().cells.has(column(l)+(b+1)))throw Error('#REF!')
 const ref=range()
 select(l,b+1);begin('='+name+'('+ref+')')
}
export function FormulasPanel(){
 const [filter,setFilter]=useDraft('',app.functionFilter),spill=grid().spills.get(key()),value=grid().show(key())
 useEffect(()=>{app.functionFilter=''},[])
 return <>
  <Act run={iterationDialog}>{t('Iterative calculation','Cálculo iterativo')}</Act>
  <Act primary run={catalogDialog}>{t('Formula catalogue','Catálogo de fórmulas')}</Act>
  <Act run={()=>formulaDialog()}>{t('Formula editor','Editor de fórmulas')}</Act>
  {grid().cells.get(key())?.startsWith('=')&&<Act run={()=>formulaDialog(true)}>{t('Explain formula','Explicar fórmula')}</Act>}
  <p>{t('XLOOKUP and XMATCH support exact (0), next smaller (−1) and next larger (1). Use −1 for reverse search in the final argument.','XLOOKUP y XMATCH admiten coincidencia exacta (0), menor (−1) y mayor (1). Usa −1 como último argumento para buscar desde el final.')}</p>
  <h3>{t('Array formulas','Fórmulas matriciales')}</h3>
  <p>{t('Results fill nearby empty cells. Edit the first cell.','Los resultados ocupan celdas vacías cercanas. Edita la primera celda.')}</p>
  {spill&&<Act run={()=>select(...point(spill.root))}>{t('Go to source','Ir al origen')+' · '+spill.root}</Act>}
  <h3>{t('Insert function','Insertar función')}</h3>
  <Field label={t('Filter','Filtrar')} value={filter} onChange={setFilter}/>
  <Actions>{functions.filter(name=>name.includes(filter.toUpperCase())).map(name=><Act key={name} run={()=>insertFunction(name)}>{name}</Act>)}</Actions>
  <h3>{t('Trace references','Rastrear referencias')}</h3>
  <p>{key()+'  '+app.view.raw+'  →  '+value}</p>
  {[...grid().refs.get(key())||[]].slice(0,75).map(ref=><Act key={ref} run={()=>goTo(ref,switchTo)}>{ref}</Act>)}
 </>
}
