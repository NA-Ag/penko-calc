import {focusMode,toggleLines,toggleTheme} from '../calc/book'
import {setZoom} from '../calc/tools'
import {Act} from '../components/actions'
import {t} from '../language'
import {Actions} from './parts'

export function ViewPanel(){
 return <>
  <h3>{t('Workspace','Espacio de trabajo')}</h3>
  <Act run={toggleTheme}>{t('Toggle dark mode','Alternar modo oscuro')}</Act>
  <Act run={toggleLines}>{t('Gridlines','Cuadrícula')}</Act>
  <Act run={focusMode}>{t('Focus · Esc','Enfoque · Esc')}</Act>
  <Actions>{[.75,1,1.25,1.5].map(zoom=><Act key={zoom} run={()=>setZoom(zoom)}>{zoom*100+'%'}</Act>)}</Actions>
  <h3>{t('Keyboard','Teclado')}</h3>
  <p>{t('F2 edit · Ctrl+F find · Ctrl+S save · Shift + arrows select · Ctrl+Z undo · Ctrl+Y redo','F2 editar · Ctrl+F buscar · Ctrl+S guardar · Mayús + flechas seleccionar · Ctrl+Z deshacer · Ctrl+Y rehacer')}</p>
 </>
}
