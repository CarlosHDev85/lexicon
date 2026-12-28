import { BANK } from '../../hooks/bank'
import { fromBank, norm, type Offer } from '../../hooks/core'

type ProjectTerm = { offer:Offer, cues:RegExp }
const term = (w:string,d:string,eg:string,cues:RegExp):ProjectTerm => ({
  offer:{w,d,eg,kind:'craft',why:'Puede ayudarte a concretar el aspecto que buscas.',from:'bank'},cues,
})

// These entries are intentionally limited to visual realism in games. Other
// projects use the existing bank, which only returns entries with matching cues.
const graphics:ProjectTerm[] = [
  term('oclusión ambiental','Oscurecimiento suave donde superficies cercanas bloquean parte de la luz ambiental.','Oscurece la unión del bordillo con la acera sin ennegrecer toda la calle.',/luz|ilumina|sombra|ambient/),
  term('filtrado anisotrópico','Mantiene más nítidas las texturas vistas en ángulo, especialmente a distancia.','Compara las marcas de la carretera a ras del suelo con y sin filtrado.',/textura|suelo|distancia|nitid/),
  term('renderizado basado en física (PBR)','Modelo de materiales que responde a la luz según propiedades como rugosidad y metalicidad.','Usa materiales PBR para madera y metal.',/material|textura|metal|madera/),
  term('rugosidad','Propiedad que controla si un reflejo se ve nítido o disperso.','Baja la rugosidad en los charcos y súbela en el asfalto seco.',/material|reflej|textura|metal|mojad/),
  term('iluminación global','Simulación de la luz que rebota entre las superficies de una escena.','Deja que una pared roja tiña suavemente la acera cercana.',/luz|ilumina|interior|escena/),
  term('dispersión subsuperficial','Efecto que simula cómo la luz penetra y se dispersa dentro de materiales como la piel.','Aplica dispersión subsuperficial sutil a la piel.',/piel|personaje|rostro|cara/),
  term('mapa de normales','Textura que cambia cómo responde la luz para sugerir detalles sin añadir geometría.','Usa un mapa de normales para los poros de la piedra.',/textura|detalle|material|superficie/),
  term('nivel de detalle (LOD)','Versiones de un objeto con distinta complejidad según su distancia a la cámara.','Reduce el nivel de detalle de los árboles lejanos.',/rendimiento|distancia|optimi|fps|arbol/),
  term('reflejos en espacio de pantalla','Reflejos calculados con lo visible en pantalla, con límites fuera de la imagen.','Gira la cámara y comprueba si desaparece el reflejo de un letrero.',/reflej|agua|mojad|pantalla/),
  term('corrección de color','Ajuste de tonos, contraste y exposición para dar coherencia visual a una escena.','Conserva detalle en las sombras al calentar los tonos del atardecer.',/color|tono|escena|noche|atardecer|cinemat/),
  term('animación procedural','Movimiento calculado en tiempo real a partir de reglas o del entorno.','Combina animación procedural con pisadas sobre terreno irregular.',/animaci|movimiento|personaje|terreno|pie/),
  term('sombras de contacto','Sombras pequeñas cerca de puntos donde los objetos se encuentran.','Añade sombras de contacto bajo los pies.',/sombra|contacto|pies|personaje/),
]

export function localProject(project:string, goal:string):Offer[] {
  const text = norm(project+' '+goal)
  if (!project.trim() || !goal.trim()) return []
  const game = /\b(videojuego|juego|game|gaming|unreal|unity|godot)\b/.test(text)
  const visual = /realis|fotorrealis|visual|grafi|ilumina|textura|material|render|3d/.test(text)
  if (game && visual) {
    const goalText = norm(goal)
    return graphics.map((entry,index) => ({...entry,index,score:(entry.cues.test(goalText) ? 2 : 0)+(entry.cues.test(text) ? 1 : 0)}))
      .filter(({offer}) => !text.includes(norm(offer.w)))
      .sort((a,b) => b.score-a.score || a.index-b.index)
      .slice(0,10).map(({offer}) => ({...offer}))
  }
  return fromBank(BANK,project+' '+goal,'es',[],10).map(o => ({...o,why:'Relacionado con lo que describiste.'}))
}
