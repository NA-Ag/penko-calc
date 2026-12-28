import {useState} from 'react'
import {apply,select} from '../calc/book'
import {grid} from '../calc/state'
import {Act} from '../components/actions'
import {Field} from '../components/ui'
import {point} from '../core/engine'
import {t} from '../language'

const matches=(query:string)=>[...grid().cells].filter(([id,raw])=>query&&(raw.includes(query)||String(grid().show(id)).includes(query)))
export function FindPanel(){
 const [query,setQuery]=useState(''),[replacement,setReplacement]=useState(''),[found,setFound]=useState<[string,string][]>([])
 const search=(text:string)=>{setQuery(text);setFound(matches(text).slice(0,60))}
 return <>
  <Field label={t('Find text','Buscar texto')} focus value={query} onChange={search}/>
  <Field label={t('Replace with','Sustituir por')} value={replacement} onChange={setReplacement}/>
  <div>{found.map(([id,raw])=><Act key={id} run={()=>select(...point(id))}>{id+' · '+raw.slice(0,30)}</Act>)}</div>
  <Act run={()=>{apply(matches(query).map(([id,raw])=>[id,raw.replaceAll(query,()=>replacement)]));search(query)}}>{t('Replace all in source','Sustituir todo en el origen')}</Act>
 </>
}
