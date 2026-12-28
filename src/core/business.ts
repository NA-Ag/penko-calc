import {Grid,column} from './engine'
import type {CellStyle,SheetInput,Styles,Translate,Value} from './types'

/** Ready-made invoice, cash flow and income statement sheets with live formulas. */
export function business(kind:string,name:string,t:Translate):SheetInput{
 const grid=new Grid(),styles:Styles=new Map()
 const dark={bold:true,bg:'#106452',color:'#ffffff'}
 const amount:CellStyle={format:'decimal'}
 const total:CellStyle={...amount,bold:true,bg:'#c9f1e4',color:'#102d28'}
 function set(k:string,v:Value,fmt?:CellStyle){
  grid.set(k,String(v))
  if(fmt)styles.set(k,fmt)
 }
 function row(r:number,values:Value[],fmt?:CellStyle){
  values.forEach((v,i)=>set(column(i+1)+r,v,fmt))
 }
 const sheet:SheetInput={name,grid,styles,freezeRow:true,widths:{1:195,2:148,3:148,4:154}}
 if(kind==='invoice'){
  row(1,[name,'',t('Reference','Referencia'),"'001"],dark)
  row(2,[t('From','Emisor'),'',t('Date','Fecha'),''])
  row(3,[t('Bill to','Cliente'),'',t('Due','Vence'),''])
  row(5,[t('Description','Descripción'),t('Quantity','Cantidad'),t('Unit price','Precio unitario'),t('Amount','Importe')],dark)
  for(let i=6;i<=17;i++){
   set('B'+i,'',{rule:'positive'})
   set('C'+i,'',amount)
   set('D'+i,'=IF(COUNT(B'+i+':C'+i+')=2,ROUND(B'+i+'*C'+i+',2),"")',amount)
  }
  sheet.tables={Items:'A5:D17'}
  set('C18','Subtotal');set('D18','=SUM(D6:D17)',amount)
  set('A19',t('Tax rate','Tasa de impuesto'));set('B19',0,{format:'percent'})
  set('C19',t('Tax','Impuesto'));set('D19','=ROUND(D18*B19,2)',amount)
  set('C20','Total',total);set('D20','=D18+D19',total)
  set('C21',t('Paid','Pagado'));set('D21',0,amount)
  set('C22',t('Balance','Saldo'),total);set('D22','=D20-D21',total)
 }else{
  const cash=kind==='cash'
  const periods=[1,2,3].map(n=>t('Period ','Periodo ')+n)
  row(1,[name,...periods],dark)
  const labels=cash?[t('Opening cash','Saldo inicial'),t('Customer receipts','Cobros'),t('Other inflows','Otras entradas'),t('Suppliers','Proveedores'),t('Payroll','Nómina'),t('Other payments','Otros pagos'),t('Net movement','Flujo neto'),t('Closing cash','Saldo final')]:
   [t('Sales','Ventas'),t('Cost of sales','Costo de ventas'),t('Gross profit','Utilidad bruta'),t('Operating expenses','Gastos operativos'),t('Operating profit','Utilidad operativa'),t('Interest expense','Gasto por intereses'),t('Tax expense','Gasto por impuestos'),t('Net income','Utilidad neta')]
  for(const [i,label] of labels.entries())set('A'+(i+2),label)
  for(const c of ['B','C','D']){
   const formulas:Record<number,string>=cash?{8:'=SUM(@3:@4)-SUM(@5:@7)',9:'=@2+@8'}:{4:'=@2-@3',6:'=@4-@5',9:'=@6-@7-@8'}
   if(cash&&c!=='B')formulas[2]=c==='C'?'=B9':'=C9'
   for(let i=2;i<=9;i++)set(c+i,formulas[i]?.replaceAll('@',c)??0,formulas[i]?total:amount)
  }
 }
 return sheet
}
