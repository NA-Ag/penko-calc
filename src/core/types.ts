import type {Grid} from './engine'
import type {Recipe,JoinSpec,FlowSpec} from './analysis'
import type {Chart} from './charts'
import type {View} from './insights'
import type {PivotSpec} from './pivot'

/** What a cell can hold once it has been calculated. */
export type Value=number|string|boolean
export type Row=Value[]
export type Rows=Row[]
/** Picks the text for the current language. */
export type Translate=(en:string,es:string)=>string

export type NumberFormat='decimal'|'percent'|'currency'|'euro'|'sterling'|'integer'|'date'|'datetime'|'time'
export type Align='left'|'center'|'right'
export type Visual='bars'|'scale'|'duplicates'|'average'
export interface CellStyle{
 bold?:boolean;italic?:boolean;underline?:boolean;wrap?:boolean;locked?:boolean
 bg?:string|null;color?:string|null;align?:Align|null;format?:NumberFormat|null;size?:number
 /** Sides with a line: t, r, b and l. */
 border?:string|null
 note?:string;choices?:string[]|null;visual?:Visual|null;scope?:string|null
 above?:number|null;below?:number|null;rule?:'number'|'positive'|null
}
export type Styles=Map<string,CellStyle>
export type Tables=Record<string,string>
export type Sizes=Record<number,number>
export interface Iteration{passes:number;delta:number}
/** Notes about a file that could not be read exactly as it was saved. */
export interface ImportInfo{
 iterative:boolean;differences:string[];unchecked:number;unknownErrors:number;oldDates:number;shared:number;unresolved:number
 arrays:number;dates:number;hidden:number;merges:number;drawings:number;validations:number;panes:number
 conditional:number;skippedRules:number;tables?:number;omittedTables?:number;chartCount?:number
}
/** The parts of a sheet that affect calculation. */
export interface GridSheet{
 name:string;grid:Grid
 merges?:string[];styles?:Styles;tables?:Tables;iteration?:Iteration|null
}
/** Everything about a sheet except its cells and formats. */
export interface SheetExtras{
 widths?:Sizes;heights?:Sizes;freezeRow?:boolean;freezeCol?:boolean;example?:boolean
 grow?:string|null;query?:Recipe|null;pivot?:PivotSpec|null;relationship?:JoinSpec|null;flow?:FlowSpec|null;views?:View[]
 protection?:boolean|string;info?:ImportInfo
}
export interface SheetInput extends GridSheet,SheetExtras{chart?:Chart|null;extraCharts?:Chart[]}
export interface Sheet extends SheetInput{
 merges:string[];styles:Styles;tables:Tables;chart:Chart|null;extraCharts:Chart[]
}
export const isNumber=(v:unknown):v is number=>Number.isFinite(v)
export const errorText=(e:unknown)=>e instanceof Error?e.message:''
/** The spreadsheet error code of an exception, such as #REF!. */
export const errorCode=(e:unknown)=>errorText(e).startsWith('#')?errorText(e):'#ERROR!'
export function fail(code:string):never{throw Error(code)}
