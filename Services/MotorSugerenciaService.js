import { Mecanico } from "../models/Mecanico.js";
import { SesionTrabajo } from "../models/SesionTrabajo.js";

class MotorSugerenciaService {

  constructor() {
    this.tiempoTurno = 25;
    // this.umbralSobrecarga = 3; // <-- ELIMINADO
  }
  
  async sugerirParaAsignacionInmediata() {
    try {
      // 1. Obtenemos mecánicos que pueden trabajar AHORA
      const mecanicos = await this.listarMecanicosDisponibles(); // <-- Usa el helper (ya sin umbral)

      if (mecanicos.length === 0) {
        return {
          mecanico: null,
          sugerencia: "baja",
          motivo: "No hay mecánicos disponibles (libres o en pausa)",
          tiempo_estimado: null,
        };
      }

      // 2. Encontrar la carga histórica MÍNIMA (para el equilibrio)
      const minCargaHistorica = Math.min(
        ...mecanicos.map((m) => m.carga_historica_periodo || 0)
      );

      // 3. Calcular puntuación
      const mecanicosConDisponibilidad = await Promise.all(
        mecanicos.map(async (mecanico) => {
          const tiempoDesocupacion = await this.calcularTiempoDesocupacion(
            mecanico._id
          );
          const puntuacion = this.calcularPuntuacion(
            mecanico,
            tiempoDesocupacion,
            minCargaHistorica
          );

          return {
            ...mecanico.toObject(),
            tiempo_desocupacion: tiempoDesocupacion,
            puntuacion: puntuacion,
          };
        })
      );

      // 4. Ordenar y devolver el mejor
      const mecanicosOrdenados = mecanicosConDisponibilidad.sort(
        (a, b) => b.puntuacion - a.puntuacion
      );
      const mejorMecanico = mecanicosOrdenados[0];

      let sugerencia = "media";
      if (
        mejorMecanico.estado?.trim().toLowerCase() === "libre" &&
        mejorMecanico.carga_actual === 0
      ) {
        sugerencia = "alta";
      }

      return {
        mecanico: mejorMecanico,
        sugerencia: sugerencia,
        tiempo_estimado: mejorMecanico.tiempo_desocupacion,
        alternativas: mecanicosOrdenados.slice(1, 3),
      };
    } catch (error) {
      console.error("Error en sugerirParaAsignacionInmediata:", error);
      throw error;
    }
  }

  /**
   * PROPÓSITO 2: (Frontend/Dashboard) Encuentra al "próximo" mecánico.
   */
  async sugerirProximoDisponible() {
    try {
      // 1. Obtenemos TODOS los mecánicos que no estén 'ausentes'
      const mecanicos = await Mecanico.find({
        estado: { $ne: "ausente" },
      });

      if (mecanicos.length === 0) {
        return {
          mecanico: null,
          sugerencia: "baja",
          motivo: "No hay mecánicos (ni ocupados ni libres)",
          tiempo_estimado: null,
        };
      }

      // 2. Encontrar la carga histórica MÍNIMA (para el equilibrio)
      const minCargaHistorica = Math.min(
        ...mecanicos.map((m) => m.carga_historica_periodo || 0)
      );

      // 3. Calcular puntuación para TODOS
      let mecanicosConDisponibilidad = await Promise.all(
        mecanicos.map(async (mecanico) => {
          const tiempoDesocupacion = await this.calcularTiempoDesocupacion(
            mecanico._id
          );
          const puntuacion = this.calcularPuntuacion(
            mecanico,
            tiempoDesocupacion,
            minCargaHistorica
          );

          return {
            ...mecanico.toObject(),
            tiempo_desocupacion: tiempoDesocupacion,
            puntuacion: puntuacion,
          };
        })
      );


      // 4. Ordenar (Renumerado de 5 a 4)
      const mecanicosOrdenados = mecanicosConDisponibilidad.sort((a, b) => {
        if (Math.abs(a.puntuacion - b.puntuacion) < 1) {
          return a.tiempo_desocupacion - b.tiempo_desocupacion;
        }
        return b.puntuacion - a.puntuacion;
      });

      const mejorMecanico = mecanicosOrdenados[0];

      let sugerencia = "media";
      if (mejorMecanico.tiempo_desocupacion === 0) {
        sugerencia = "alta";
      }

      return {
        mecanico: mejorMecanico,
        sugerencia: sugerencia,
        tiempo_estimado: mejorMecanico.tiempo_desocupacion,
        alternativas: mecanicosOrdenados.slice(1, 3),
      };
    } catch (error) {
      console.error("Error en sugerirProximoDisponible:", error);
      throw error;
    }
  }

  
  /*
    (HELPER) Lista mecánicos que pueden tomar un ticket AHORA.
   */
  async listarMecanicosDisponibles() {
    const todosMecanicos = await Mecanico.find();
    return todosMecanicos.filter((mecanico) => {
      const estado = mecanico.estado?.trim().toLowerCase() || "libre";
      const estaDisponible = estado === "libre" || estado.includes("pausa");
      // const cargaAceptable = ... // <-- ELIMINADO
      return estaDisponible; // <-- Solo retornamos el estado
    });
  }
  
  /*
    (HELPER) Calcula el tiempo restante
   */
  async calcularTiempoDesocupacion(mecanicoId) {
    // Buscamos TODAS las sesiones activas o pendientes
    const sesiones = await SesionTrabajo.find({
      mecanico_id: mecanicoId,
      // ¡AQUÍ ESTÁ LA CORRECCIÓN! 'iniciata' -> 'iniciada'
      estado: { $in: ["asignada", "iniciada", "en_pausa"] },
    });

    if (sesiones.length === 0) {
      return 0;
    }

    let tiempoTotal = 0;
    for (const sesion of sesiones) {
      if (sesion.estado === "iniciada") {
        // Sesión activa: Sumar tiempo restante
        const tiempoTranscurrido = (new Date() - sesion.inicio) / (1000 * 60);
        const tiempoRestante = Math.max(
          0,
          (sesion.tiempo_estimado_min || this.tiempoTurno) - tiempoTranscurrido
        );
        tiempoTotal += tiempoRestante;
      } else if (sesion.estado === "asignada") {
        // Sesión en cola personal: Sumar 25 min
        tiempoTotal += sesion.tiempo_estimado_min || this.tiempoTurno;
      }
      // Si está 'en_pausa', no suma tiempo (está disponible)
    }
    return Math.ceil(tiempoTotal);
  }
  
  /*
    (HELPER) Calcula la puntuación (Corregido en Paso 14.2)
   */
  calcularPuntuacion(mecanico, tiempoDesocupacion, minCargaHistorica) {
    let puntuacion = 10;
    const estado = mecanico.estado?.trim().toLowerCase();

    // 1. Penalización por Carga INSTANTÁNEA
    // (Solo penalizar si NO está en pausa)
    if (estado !== "en_pausa") {
      puntuacion -= mecanico.carga_actual * 2;
    }

    // 2. Penalización por VELOCIDAD (Tiempo de espera)
    puntuacion -= tiempoDesocupacion / 5;

    // 3. Bonus por disponibilidad INMEDIATA
    // (Ahora 'libre' Y 'en_pausa' reciben el bonus)
    if (estado === "libre" || estado === "en_pausa") {
      puntuacion += 5;
    }

    // 4. Penalización por EQUILIBRIO (Carga histórica)
    const diferenciaCarga =
      (mecanico.carga_historica_periodo || 0) - minCargaHistorica;
    puntuacion -= diferenciaCarga * 10;
    
    return Math.max(0, puntuacion);
  }
 
}

// Exportamos una única instancia del servicio
export default new MotorSugerenciaService();

