import type {ReactNode} from 'react'
import {key,range,single} from '../calc/state'

export const Actions=({className='',children}:{className?:string;children:ReactNode})=><div className={'actions '+className}>{children}</div>
export const rangeLabel=()=>single()?key():range()
