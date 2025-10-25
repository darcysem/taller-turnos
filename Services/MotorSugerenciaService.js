import { Mecanico } from '../models/Mecanico.js';
import { SesionTrabajo } from '../models/SesionTrabajo.js';

class MotorSugerenciaService {
  constructor() {
    this.tiempoTurno = 25; // minutos
    this.umbralSobrecarga = 3;
  }

  async listarMecanicosDisponibles() {
  // Buscar todos los mecánicos y filtrar después
  const todosMecanicos = await Mecanico.find();
  
  return todosMecanicos.filter(mecanico => {
    // Convertir estado a minúsculas para comparación
    const estado = mecanico.estado?.toLowerCase() || 'libre';
    const estaDisponible = estado === 'libre' || estado === 'disponible' || estado.includes('pausa');
    const cargaAceptable = (mecanico.carga_actual || 0) < this.umbralSobrecarga;
    
    return estaDisponible && cargaAceptable;
  });
}

  async sugerirMecanico() {
    try {
      const mecanicos = await this.listarMecanicosDisponibles();
      
      if (mecanicos.length === 0) {
        return { 
          mecanico: null, 
          sugerencia: 'baja',
          motivo: 'No hay mecánicos disponibles',
          tiempo_estimado: null
        };
      }

      // Calcular disponibilidad para cada mecánico
      const mecanicosConDisponibilidad = await Promise.all(
        mecanicos.map(async (mecanico) => {
          const tiempoDesocupacion = await this.calcularTiempoDesocupacion(mecanico._id);
          const puntuacion = this.calcularPuntuacion(mecanico, tiempoDesocupacion);
          
          return {
            ...mecanico.toObject(),
            tiempo_desocupacion: tiempoDesocupacion,
            puntuacion: puntuacion
          };
        })
      );

      // Ordenar por mejor puntuación (mayor a menor)
      const mecanicosOrdenados = mecanicosConDisponibilidad.sort((a, b) => 
        b.puntuacion - a.puntuacion
      );

      const mejorMecanico = mecanicosOrdenados[0];
      
      // Determinar nivel de sugerencia por color
      let sugerencia = 'media';
      if (mejorMecanico.estado === 'libre' && mejorMecanico.carga_actual === 0) {
        sugerencia = 'alta';
      } else if (mejorMecanico.puntuacion < 5) {
        sugerencia = 'baja';
      }

      return {
        mecanico: mejorMecanico,
        sugerencia: sugerencia,
        tiempo_estimado: mejorMecanico.tiempo_desocupacion,
        alternativas: mecanicosOrdenados.slice(1, 3) // Top 3
      };
    } catch (error) {
      console.error('Error en sugerirMecanico:', error);
      throw error;
    }
  }

  async listarMecanicosDisponibles() {
    return await Mecanico.find({
      estado: { $in: ['libre', 'ocupado'] }
    });
  }

  async calcularTiempoDesocupacion(mecanicoId) {
    const sesionesActivas = await SesionTrabajo.find({
      mecanico_id: mecanicoId,
      estado: { $in: ['iniciada', 'en_pausa'] }
    }).populate('ticket_id');
    
    if (sesionesActivas.length === 0) {
      return 0; // Ya está libre
    }

    // Calcular tiempo restante de sesiones activas
    let tiempoTotal = 0;
    for (const sesion of sesionesActivas) {
      if (sesion.estado === 'en_pausa') {
        // Si está en pausa, asumimos que puede reanudar inmediatamente
        tiempoTotal += sesion.tiempo_estimado_min || this.tiempoTurno;
      } else {
        // Calcular tiempo transcurrido y restante
        const tiempoTranscurrido = (new Date() - sesion.inicio) / (1000 * 60);
        const tiempoRestante = Math.max(0, (sesion.tiempo_estimado_min || this.tiempoTurno) - tiempoTranscurrido);
        tiempoTotal += tiempoRestante;
      }
    }

    return Math.ceil(tiempoTotal);
  }

  calcularPuntuacion(mecanico, tiempoDesocupacion) {
    let puntuacion = 10; // Puntuación base

    // Penalizar por carga actual
    puntuacion -= mecanico.carga_actual * 2;

    // Penalizar por tiempo de desocupación
    puntuacion -= tiempoDesocupacion / 5;

    // Bonus si está libre
    if (mecanico.estado === 'libre') {
      puntuacion += 5;
    }

    return Math.max(0, puntuacion);
  }
}


export default new MotorSugerenciaService();