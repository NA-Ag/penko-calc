# Penko Script · Calc 0.2

Guía práctica de la versión alfa web. Los ejemplos numerados funcionan por separado en una hoja vacía salvo cuando se especifique una tabla. Empieza con Nuevo, abre Automatizar → Penko Script, sustituye el ejemplo, pulsa Vista previa y comprueba cada destino. Aplicar confirma los cambios. Deshacer revierte el lote en un paso. Conserva una copia del programa en texto. Al guardar el libro se conservan las celdas, pero no el programa.

## 1 · Compara un valor fijo con un resultado dinámico

```text
SET A1 = 12
SET B1 = 5
SET C1 = A1 * B1
FORMULA D1 = A1 * B1
```

Ambos resultados empiezan en 60. Después de aplicar, cambia A1 a 10. C1 conserva 60 y D1 muestra 50. Usa SET para registrar una cantidad acordada y FORMULA para una cifra que deba actualizarse.

## 2 · Completa una serie y calcula su total

```text
LET PRICE = 4
FOR I = 2 TO 5
  SET A[I] = I - 1
  SET B[I] = PRICE
  FORMULA C[I] = A[I] * B[I]
END
FORMULA C6 = SUM(C2:C5)
```

Las cantidades son 1, 2, 3 y 4. El total es 40. Cambia B5 a 5 y el total será 44. El bucle sustituye [I] por un número de fila. Mira la fórmula de C5. Al terminar el programa, la hoja no tiene variables llamadas I ni PRICE.

## 3 · Trabaja con un divisor igual a cero

```text
SET A1 = 18
SET B1 = 0
FORMULA C1 = IF(B1=0,"—",ROUND(A1/B1,2))
```

C1 muestra una raya. Escribe 7 en B1 para obtener 2.57. IF evalúa la rama seleccionada. La otra rama también necesita una sintaxis válida.

## 4 · Conserva los identificadores como texto

```text
// 0017
SET A1 = "0017"
SET B1 = "ID-" & A1
SET C1 = "A ""B"""
```

B1 muestra ID-0017. C1 contiene A seguida de un espacio y una B entre comillas. Para incluir comillas en una cadena, escríbelas dos veces. La vista previa puede mostrar un apóstrofo inicial que identifica una celda de texto.

## Referencia

Escribe una instrucción por línea. Las palabras clave y las variables no distinguen mayúsculas. Usa nombres de funciones y órdenes en inglés en ambas interfaces. Usa punto decimal y comas entre argumentos. Respeta los espacios de los ejemplos, especialmente los espacios simples en FOR. Se ignoran las líneas vacías y las que empiezan por //.

- **LET** asigna o sustituye una variable cuyo nombre solo admite letras de la A a la Z. Evita los nombres de funciones y TRUE o FALSE. No puedes reasignar un contador activo. Las demás variables duran hasta el final del programa.

- **SET** evalúa la parte derecha una vez. Las líneas siguientes ven los cambios anteriores. Si varias instrucciones modifican una celda, la vista previa muestra la última escritura. Usa una cadena vacía para borrar una celda. Un resultado booleano directo se guarda como texto por ahora.

- **FORMULA** guarda la parte derecha como fórmula. No añadas otro signo igual después de la asignación. Los corchetes se sustituyen antes de guardar. Una variable sin corchetes no estará disponible al calcular la fórmula. Guarda primero su valor en una celda. La vista previa calcula las fórmulas modificadas y se detiene si hay errores de cálculo.

- **FOR … TO … END** usa números enteros literales no negativos en orden ascendente e incluye los dos extremos. Las filas empiezan en 1. Usa nombres distintos para los contadores anidados. Los corchetes sustituyen una variable fuera de las comillas.

### Expresiones y límites

Los operadores de mayor a menor prioridad son % posfijo, signos unarios, ^, * y /, + y -, &, y las comparaciones = <> < > <= >=. A igual prioridad se evalúa de izquierda a derecha. Usa paréntesis para evitar dudas. El texto distingue mayúsculas. A1 y $A$1 leen la misma celda. Usa rangos rectangulares dentro de funciones en la hoja actual.

SUM, COUNT, AVERAGE, MIN y MAX usan valores numéricos. ABS toma un número. ROUND toma un número y la cantidad de decimales. IF toma una condición, el resultado verdadero y el falso. Lee otras hojas con Presupuesto!D7 o 'Curso 1'!A1. El programa escribe en la hoja activa. No hay VBA, acceso a archivos ni ejecución automática.

Los límites incluyen 32 767 unidades UTF-16 por programa, cuatro bucles anidados, 10 000 destinos distintos, un presupuesto compartido de 150 000 pasos del intérprete, 2048 componentes por expresión evaluada y 100 000 celdas por rango. Un rango grande puede agotar antes el presupuesto de pasos.

### Solución de problemas

- **#NAME?** Revisa nombres, duración de variables y funciones compatibles. **#REF!** Comprueba direcciones de A1 a XFD1048576.

- **#DIV/0!** Revisa el divisor o un promedio sin números. **#VALUE!** Busca texto en operaciones aritméticas. **#NUM!** Revisa si el resultado supera el límite numérico.

- **#CYCLE!** Sigue las referencias hasta la celda de origen. **#ERROR!** Revisa la puntuación y cada END. **#LIMIT!** Reduce el lote, los niveles anidados o la profundidad de las referencias.


## 5 · Funciones, comprobaciones y decisiones

```text
DEF NET(PRICE, RATE) = ROUND(PRICE * (1 - RATE), 2)
SET A1 = NET(80, 0.25)
CHECK A1 >= 0
IF A1 < 70
  FILL A1 MINT
  BOLD A1
ELSE
  COLOR A1 RED
END
```

A1 vale 60 con fondo menta y negrita. DEF define un cálculo para esta ejecución. Usa parámetros o direcciones de celda en su cuerpo. Llámalo desde SET, LET, IF o CHECK. Una FORMULA guardada no puede usar una función temporal. Cambia 80 por -80 para ver cómo CHECK rechaza el lote sin cambiar la hoja.

## 6 · Extender fórmulas y graficar resultados

```text
SET A1 = "N"
SET B1 = "N²"
FOR I = 2 TO 5
  SET A[I] = I - 1
END
FORMULA B2:B5 = A2 ^ 2
BOLD A1:B1
CHART A1:B5 LINE
```

Abre Insertar para ver el gráfico. Los puntos son 1, 4, 9 y 16. Usa BAR para barras. FORMULA ajusta referencias desde la esquina superior izquierda. $A$2 permanece fija. SET rellena un rango con un valor calculado una sola vez. CLEAR borra el contenido y conserva los estilos.

Usa CHART A1:B5 SCATTER para graficar pares numéricos y ajustar una recta. La primera columna indica X y la última indica Y. R² aparece cuando ambas varían.

FORMAT B2:B5 CURRENCY cambia la presentación sin modificar los valores. También puedes usar INTEGER, DECIMAL, PERCENT, EURO, STERLING, DATE y GENERAL. La grabadora también registra formatos numéricos.

## 7 · Limpiar una lista

```text
SET A1 = "ID"
SET A2 = 10
SET A3 = 2
SET A4 = 10
UNIQUE A1:A4
SORT A1:A4 DESC
```

UNIQUE conserva la primera aparición de cada fila según sus valores y limpia las posiciones sobrantes. SORT ordena por la primera columna con ASC como opción predeterminada. Ambas conservan la primera fila del rango como encabezado. Incluye todas las columnas relacionadas. Las celdas externas no se mueven. Revisa las filas vacías antes de aplicar.

## 8 · Tablas con nombre

Abre el ejemplo escolar en inglés o crea una tabla llamada Supplies con los encabezados Quantity, Unit cost y Total. Selecciona los encabezados y datos y elige Datos → Definir. En el código se omiten los espacios de los encabezados. El alias de cada fila se convierte en direcciones de celda. Cambiar después un encabezado no modifica las fórmulas ya escritas.

```text
FOR EACH row IN TABLE "Supplies"
  FORMULA row.Total = row.Quantity * row.UnitCost
  IF row.Total > 200
    FILL row.Total MINT
  END
END
```

Usa row.Cantidad y row.CostoUnitario en el ejemplo español. #TABLE! indica que falta la tabla, #COLUMN! que no se encontró el encabezado y #HEADER! que hay encabezados vacíos o repetidos.

## Uso del editor

Grabar captura ediciones de una hoja, como escritura en celdas, negrita, colores, orden y gráficos. Parar añade las instrucciones al editor. No generaliza rangos ni graba la navegación, Deshacer o todo el formato. Usa bloques para crear instrucciones. La flecha cambia su orden. Añade los bloques al código antes de abrir la vista previa.

Pulsa un número de línea para pausar antes de una instrucción. Paso avanza una instrucción. Seguir ejecuta hasta la próxima pausa. La traza muestra variables y la última escritura. Parar descarta la vista previa. Revisa los recuentos y los cambios antes de aplicar. Los cálculos usan una copia. Tras editar el libro debes repetir la vista previa. Cada ejecución sin pausas tiene un límite de ocho segundos.

BOLD admite ON u OFF. COLOR cambia el texto y FILL el fondo. Usa RED, GREEN, BLUE, GOLD, WHITE, BLACK, MINT, ROSE o un color hexadecimal de seis dígitos que empiece por #.

## Si vienes de VBA

Usa SET para Range.Value, FORMULA para Range.Formula y FOR … END para For … Next. Sustituye Selection por direcciones explícitas. CHECK cancela el lote si la condición es falsa. #ARGS! indica un número incorrecto de argumentos. #END! indica que falta END. Importar un libro no traduce VBA. Los programas se comparten por separado en archivos de texto .pks.



## Penko Script Visual

Abre Automatizar → Penko Script Visual. Elige una tabla con nombre de la hoja actual o un rango con encabezados únicos. Pulsa Añadir paso para crear una secuencia. Arrastra un título sobre otro paso o usa las flechas para reordenar. Cada contador indica cuántos registros quedan. La vista previa conserva el origen. Guarda con ↓ .pks antes de cerrar. Abrir .pks recupera programas REPORT. Reemplazar código del editor sustituye el borrador actual por el programa generado.

Prueba este ejemplo con el material escolar en español.

```text
REPORT TABLE "Supplies"
TRIM "Material"
KEEP "Cantidad" >= "24"
CALC "Importe" = "Cantidad" * "Costo unitario"
DESC "Importe"
OUTPUT DASHBOARD
```

Un programa REPORT se ejecuta por separado y no admite órdenes de edición de celdas. Para un rango fijo usa REPORT A1:D6 en lugar de REPORT TABLE "Supplies". Escribe los encabezados y valores del filtro como cadenas JSON entre comillas. Los encabezados deben coincidir exactamente.

- TRIM, UPPER y LOWER transforman texto. FILLED excluye celdas vacías. UNIQUE conserva la primera fila de cada valor. ASC y DESC ordenan registros completos por la columna indicada.
- KEEP acepta = y <> para comparar texto sin distinguir mayúsculas. <, <=, > y >= requieren un valor numérico y solo seleccionan celdas numéricas.
- CALC agrega una columna con nombre único a partir de dos columnas mediante +, -, * o /. Los operandos vacíos dejan el resultado en blanco. El texto y la división por cero detienen la vista previa. Los pasos siguientes pueden usar el nuevo encabezado.
- OUTPUT SHEET, OUTPUT DASHBOARD y OUTPUT CSV requieren una acción después de la vista previa. El panel crea primero una hoja. CSV exporta valores. Al cambiar de libro, selecciona el origen adecuado.

Se admiten 32 transformaciones, 32 767 caracteres y 100 000 celdas incluidos los encabezados. Guarda el programa por separado del libro.


### Etiquetas condicionales y pasos reutilizables

En Penko Script Visual, selecciona **Si / si no** para agregar una columna de etiquetas. Si el origen tiene una columna Ganancia, inserta `BRANCH "Estado" IF "Ganancia" < "500" THEN "Revisar" ELSE "OK"` entre REPORT y OUTPUT. Agrega `KEEP "Estado" = "Revisar"` para extraer las filas marcadas. Las comparaciones siguen las reglas de KEEP. Cada fila recibe una de dos etiquetas. Las ramas no ejecutan programas independientes.

**Duplicar paso** copia un nodo. **Añadir pasos de archivo** agrega las transformaciones de otro informe .pks y conserva el origen y la salida actuales. Los encabezados deben coincidir. Usa Deshacer paso para revertir la operación.
