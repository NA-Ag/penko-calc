import type {Section} from '../calc/state'
import {t} from '../language'

export const sections=():{id:Section;name:string}[]=>[
 {id:'home',name:t('Home','Inicio')},{id:'insert',name:t('Insert','Insertar')},{id:'layout',name:t('Layout','Diseño')},
 {id:'formulas',name:t('Formulas','Fórmulas')},{id:'data',name:t('Data','Datos')},{id:'review',name:t('Review','Revisar')},
 {id:'find',name:t('Find','Buscar')},{id:'view',name:t('View','Vista')},{id:'script',name:t('Automate','Automatizar')}
]
