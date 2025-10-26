import { Mecanico } from '../models/Mecanico.js';
import { SesionTrabajo } from '../models/SesionTrabajo.js';

class MotorSugerenciaService {
  constructor() {
    // Tiempo que dura cada turno de trabajo
    this.tiempoTurno = 25; // minutos
    // Límite de trabajo antes de considerar sobrecarga
    this.umbralSobrecarga = 3;
  }

  async listarMecanicosDisponibles() {
    // Obtenemos todos los mecánicos
    const todosMecanicos = await Mecanico.find();
    
    // Filtramos solo los que pueden trabajar ahora
    return todosMecanicos.filter(mecanico => {
      // Verificamos si su estado les permite trabajar
      const estado = mecanico.estado?.toLowerCase() || 'libre';
      const estaDisponible = estado === 'libre' || estado === 'disponible' || estado.includes('pausa');
      
      // Revisamos que no tengan demasiado trabajo
      const cargaAceptable = (mecanico.carga_actual || 0) < this.umbralSobrecarga;
      
      // Solo incluimos si cumple ambas condiciones
      return estaDisponible && cargaAceptable;
    });
  }

  async sugerirMecanico() {
    try {
      // Obtenemos mecánicos que pueden trabajar
      const mecanicos = await this.listarMecanicosDisponibles();
      
      // Si no hay nadie disponible, avisamos
      if (mecanicos.length === 0) {
        return { 
          mecanico: null, 
          sugerencia: 'baja',
          motivo: 'No hay mecánicos disponibles',
          tiempo_estimado: null
        };
      }

      // Para cada mecánico, calculamos cuándo estará libre
      const mecanicosConDisponibilidad = await Promise.all(
        mecanicos.map(async (mecanico) => {
          // Calculamos cuánto tiempo hasta que quede libre
          const tiempoDesocupacion = await this.calcularTiempoDesocupacion(mecanico._id);
          // Le damos una puntuación según qué tan bueno es para asignarle trabajo
          const puntuacion = this.calcularPuntuacion(mecanico, tiempoDesocupacion);
          
          return {
            ...mecanico.toObject(),
            tiempo_desocupacion: tiempoDesocupacion,
            puntuacion: puntuacion
          };
        })
      );

      // Ordenamos de mejor a peor opción
      const mecanicosOrdenados = mecanicosConDisponibilidad.sort((a, b) => 
        b.puntuacion - a.puntuacion
      );

      // El mejor es el primero de la lista
      const mejorMecanico = mecanicosOrdenados[0];
      
      // Decidimos qué tan buena es la sugerencia
      let sugerencia = 'media';
      // Si está libre y sin trabajo, es la mejor opción
      if (mejorMecanico.estado === 'libre' && mejorMecanico.carga_actual === 0) {
        sugerencia = 'alta';
      } else if (mejorMecanico.puntuacion < 5) {
        // Si tiene baja puntuación, es opción débil
        sugerencia = 'baja';
      }

      // Devolvemos la sugerencia con alternativas
      return {
        mecanico: mejorMecanico,
        sugerencia: sugerencia,
        tiempo_estimado: mejorMecanico.tiempo_desocupacion,
        alternativas: mecanicosOrdenados.slice(1, 3) // También mostramos otras opciones
      };
    } catch (error) {
      console.error('Error en sugerirMecanico:', error);
      throw error;
    }
  }

  async calcularTiempoDesocupacion(mecanicoId) {
    // Buscamos las tareas que está haciendo el mecánico
    const sesionesActivas = await SesionTrabajo.find({
      mecanico_id: mecanicoId,
      estado: { $in: ['iniciada', 'en_pausa'] }
    }).populate('ticket_id');
    
    // Si no tiene tareas activas, está libre ahora
    if (sesionesActivas.length === 0) {
      return 0;
    }

    // Calculamos cuánto tiempo falta para que termine sus tareas
    let tiempoTotal = 0;
    for (const sesion of sesionesActivas) {
      if (sesion.estado === 'en_pausa') {
        // Si está pausado, asumimos el tiempo completo del turno
        tiempoTotal += sesion.tiempo_estimado_min || this.tiempoTurno;
      } else {
        // Calculamos cuánto tiempo lleva trabajando y cuánto le falta
        const tiempoTranscurrido = (new Date() - sesion.inicio) / (1000 * 60);
        const tiempoRestante = Math.max(0, (sesion.tiempo_estimado_min || this.tiempoTurno) - tiempoTranscurrido);
        tiempoTotal += tiempoRestante;
      }
    }

    // Redondeamos hacia arriba el tiempo total
    return Math.ceil(tiempoTotal);
  }

  calcularPuntuacion(mecanico, tiempoDesocupacion) {
    // Empezamos con una puntuación base
    let puntuacion = 10;

    // Menos puntos si ya tiene mucho trabajo
    puntuacion -= mecanico.carga_actual * 2;

    // Menos puntos si tardará mucho en quedar libre
    puntuacion -= tiempoDesocupacion / 5;

    // Más puntos si está completamente libre
    if (mecanico.estado === 'libre') {
      puntuacion += 5;
    }

    // La puntuación nunca puede ser negativa
    return Math.max(0, puntuacion);
  }
}

// Exportamos una única instancia del servicio
export default new MotorSugerenciaService();