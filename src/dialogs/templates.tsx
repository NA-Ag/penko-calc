import {confirmReplace,openDialog,reset,sample,select} from '../calc/book'
import {app} from '../calc/state'
import {Act,Leave} from '../components/actions'
import {business} from '../core/business'
import {column,Grid} from '../core/engine'
import {dashboardTemplate,type View} from '../core/insights'
import {reportCode,shift} from '../core/language'
import type {Row,Styles} from '../core/types'
import {t} from '../language'
import {formulaDialog} from './formulas'
import {reportStudio} from './report/ReportStudio'
import {visualDialog} from './visual'

function salesExample(){
 const name=t('Sales tracker','Registro de ventas'),grid=new Grid(),styles:Styles=new Map()
 const headers=[t('Month','Mes'),t('Region','Región'),t('Product','Producto'),t('Sales','Ventas'),t('Cost','Costo'),t('Profit','Ganancia')]
 const regions=[t('North','Norte'),t('South','Sur'),t('West','Oeste')]
 const products=[t('Notebooks','Cuadernos'),t('Pencils','Lápices'),t('Folders','Carpetas')]
 const write=(r:number,row:Row)=>row.forEach((v,i)=>{
  const id=column(i+1)+r
  grid.set(id,String(v))
  styles.set(id,r===1?{bg:'#105949',color:'#ffffff',bold:true}:i===5?{format:'decimal',visual:'bars',scope:'F2:F37'}:{...(r%2?{bg:'#eef7f5'}:{}),...(i>2?{format:'decimal'}:{})})
 })
 write(1,headers)
 for(let i=0;i<36;i++){
  const month=1+Math.floor(i/3),r=i+2
  write(r,[month,regions[i%3],products[(month+i)%3],1200+month*90+i%3*210,850+(i*79)%430,'=D'+r+'-E'+r])
 }
 const ref='A1:F37',table=t('Sales','Ventas')
 const view:View={name:t('Monthly overview','Resumen mensual'),table,range:ref,headers,measure:3,op:'sum',dims:[1,2],denominator:3,filters:[],shift:0,period:0,board:dashboardTemplate(2)}
 reset(name,[{name,grid,styles,tables:{[table]:ref},views:[view],freezeRow:true,widths:{1:92,2:135,3:175,4:120,5:120,6:128}}])
 openDialog({title:name,text:t('These 36 fictional sales are ready to edit. Change D2 and watch F2 recalculate. Pick a tool to try now.','Estas 36 ventas ficticias están listas para editar. Cambia D2 y observa el nuevo resultado en F2. Elige una herramienta para probarla.'),body:<>
  <Act primary run={()=>reportStudio(view)}>{t('Explore the dashboard','Explorar el panel')}</Act>
  <Leave run={()=>{select(6,2);formulaDialog(true)}}>{t('Explain profit','Explicar la ganancia')}</Leave>
  <Act run={()=>{
   app.script=reportCode({table,steps:[{op:'BRANCH',field:headers[5],name:t('Status','Estado'),sign:'<',value:'500',yes:t('Review','Revisar'),no:'OK'}],output:'SHEET'})
   visualDialog()
  }}>Penko Script Visual</Act>
  <Leave run={()=>select(4,2)}>{t('Edit sales','Editar ventas')}</Leave>
 </>})
}
/** A sheet with headings and one formula repeated down the last column. */
function formulaSheet(name:string,headers:string[],formula:string){
 const grid=new Grid(),styles:Styles=new Map()
 headers.forEach((v,i)=>{const id=column(i+1)+'1';grid.set(id,v);styles.set(id,{bold:true,bg:'#106452',color:'#ffffff'})})
 for(let r=2;r<=31;r++)grid.set(column(headers.length)+r,shift(formula,0,r-2))
 reset(name,[{name,grid,styles,freezeRow:true,widths:{1:190}}])
}
export function templates(){
 const useBusiness=(kind:string,name:string)=>()=>reset(name,[business(kind,name,t)])
 const useFormula=(name:string,headers:string[],formula:string)=>()=>formulaSheet(name,headers,formula)
 const names={invoice:t('Invoice','Factura'),income:t('Income statement','Estado de resultados'),cash:t('Cash flow','Flujo de efectivo'),grades:t('Gradebook','Calificaciones'),stock:t('Inventory','Inventario'),month:t('Monthly budget','Presupuesto mensual')}
 const cards:[string,string,()=>void][]=[
  [names.invoice,t('Items, quantities and totals','Artículos, cantidades y totales'),useBusiness('invoice',names.invoice)],
  [names.income,t('Compare revenue and expenses','Compara ingresos y gastos'),useBusiness('income',names.income)],
  [names.cash,t('Track cash in and out','Controla entradas y salidas de efectivo'),useBusiness('cash',names.cash)],
  [t('Classroom budget','Presupuesto escolar'),t('Price a list of school supplies','Calcula el costo del material escolar'),sample],
  [names.grades,t('Average three assignments','Promedia tres tareas'),useFormula(names.grades,[t('Student','Estudiante'),'1','2','3',t('Average','Media')],'=IF(COUNT(B2:D2)=0,"",AVERAGE(B2:D2))')],
  [names.stock,t('Calculate remaining stock','Calcula las existencias'),useFormula(names.stock,[t('Item','Artículo'),t('Opening','Inicial'),t('In','Entradas'),t('Out','Salidas'),t('Balance','Saldo')],'=B2+C2-D2')],
  [names.month,t('Compare plans with spending','Compara gastos y presupuesto'),useFormula(names.month,[t('Category','Categoría'),t('Planned','Plan'),t('Spent','Gastos'),t('Balance','Saldo')],'=B2-C2')]
 ]
 openDialog({title:t('Templates','Plantillas'),className:'templateStudio',body:<>
  <div className="templateIntro">
   <strong>{t('Learn with a working spreadsheet','Aprende con una hoja de cálculo')}</strong>
   <p>{t('Explore a year of sample sales. Follow a formula, filter a dashboard or build a rule.','Explora un año de ventas de ejemplo. Sigue una fórmula, filtra un panel o crea una regla.')}</p>
   <Leave primary run={()=>confirmReplace(salesExample)}>{t('Sales tracker','Registro de ventas')}</Leave>
  </div>
  <div className="templateGrid">{cards.map(([name,description,open])=><Leave key={name} aria-label={name} run={()=>confirmReplace(open)}><strong>{name}</strong><span>{description}</span></Leave>)}</div>
 </>})
}
