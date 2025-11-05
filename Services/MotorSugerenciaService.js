import { Mecanico } from "../models/Mecanico.js";
import { SesionTrabajo } from "../models/SesionTrabajo.js";
/*
 * =================================================================
 * ⬇️ INICIO DE CÓDIGO MODIFICADO (PASO 3.1) ⬇️
 * =================================================================
 * Explicación:
 * Importamos Ticket para poder consultar la carga futura ('Programado').
 */
import { Ticket } from "../models/Ticket.js";
/*
 * =================================================================
 * ⬆️ FIN DE CÓDIGO MODIFICADO ⬆️
 * =================================================================
 */

class MotorSugerenciaService {
  /*
   * (Tu código existente - Sin cambios)
   */
  constructor() {
    this.tiempoTurno = 25;
    // this.umbralSobrecarga = 3; // <-- ELIMINADO
  }

  /**
   * PROPÓSITO 1: (Backend) Encuentra al mejor mecánico disponible AHORA.
   * Busca solo 'libre' y 'en_pausa'.
   */
  async sugerirParaAsignacionInmediata() {
    try {
      // 1. Obtenemos mecánicos que pueden trabajar AHORA
      const mecanicos = await this.listarMecanicosDisponibles();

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

          /*
           * =================================================================
           * ⬇️ INICIO DE CÓDIGO MODIFICADO (PASO 3.3) ⬇️
           * =================================================================
           * Explicación:
           * Calculamos la carga TOTAL (Actual + Programada)
           */
          const cargaProgramada = await this._getCargaProgramada(mecanico._id);
          const cargaTotalPendiente =
            (mecanico.carga_actual || 0) + cargaProgramada;
          /*
           * =================================================================
           * ⬆️ FIN DE CÓDIGO MODIFICADO ⬆️
           * =================================================================
           */

          const puntuacion = this.calcularPuntuacion(
            mecanico,
            tiempoDesocupacion,
            minCargaHistorica,
            cargaTotalPendiente // <-- Pasamos la nueva carga total
          );

          return {
            ...mecanico.toObject(),
            tiempo_desocupacion: tiempoDesocupacion,
            puntuacion: puntuacion,
            carga_total_calculada: cargaTotalPendiente, // (Opcional, para debug)
          };
        })
      );

      // 4. Ordenar y devolver el mejor (Sin cambios)
      const mecanicosOrdenados = mecanicosConDisponibilidad.sort(
        (a, b) => b.puntuacion - a.puntuacion
      );
      const mejorMecanico = mecanicosOrdenados[0];

      let sugerencia = "media";
      if (
        mejorMecanico.estado?.trim().toLowerCase() === "libre" &&
        mejorMecanico.carga_actual === 0 // Ojo: carga_actual sigue siendo la de hoy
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

          /*
           * =================================================================
           * ⬇️ INICIO DE CÓDIGO MODIFICADO (PASO 3.3) ⬇️
           * =================================================================
           * Explicación:
           * Calculamos la carga TOTAL (Actual + Programada)
           */
          const cargaProgramada = await this._getCargaProgramada(mecanico._id);
          const cargaTotalPendiente =
            (mecanico.carga_actual || 0) + cargaProgramada;
          /*
           * =================================================================
           * ⬆️ FIN DE CÓDIGO MODIFICADO ⬆️
           * =================================================================
           */

          const puntuacion = this.calcularPuntuacion(
            mecanico,
            tiempoDesocupacion,
            minCargaHistorica,
            cargaTotalPendiente // <-- Pasamos la nueva carga total
          );

          return {
            ...mecanico.toObject(),
            tiempo_desocupacion: tiempoDesocupacion,
            puntuacion: puntuacion,
            carga_total_calculada: cargaTotalPendiente, // (Opcional, para debug)
          };
        })
      );

      /*
       * (Tu código existente - Sin cambios)
       * Filtro de umbral eliminado
       */

      // 4. Ordenar (Sin cambios)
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
   * (Tu código existente - Sin cambios)
   * Helper para listar mecánicos
   */
  async listarMecanicosDisponibles() {
    const todosMecanicos = await Mecanico.find();
    return todosMecanicos.filter((mecanico) => {
      const estado = mecanico.estado?.trim().toLowerCase() || "libre";
      const estaDisponible = estado === "libre" || estado.includes("pausa");
      return estaDisponible;
    });
  }

  /*
   * =================================================================
   * ⬇️ INICIO DE CÓDIGO NUEVO (PASO 3.2) ⬇️
   * =================================================================
   * Explicación:
   * Nuevo helper que cuenta los tickets futuros (estado 'Programado')
   * asignados a un mecánico específico.
   */
  /**
   * (HELPER) Calcula la carga futura (tickets 'Programado')
   */
  async _getCargaProgramada(mecanicoId) {
    try {
      const hoy = new Date();
      hoy.setHours(0, 0, 0, 0);

      const cargaProgramada = await Ticket.countDocuments({
        mecanico_id: mecanicoId,
        estado: "Programado",
        fecha_reserva: { $gte: hoy }, // Que sean de hoy en adelante
      });

      return cargaProgramada;
    } catch (error) {
      console.error(
        `Error al calcular carga programada para ${mecanicoId}:`,
        error
      );
      return 0; // Devolver 0 en caso de error
    }
  }
  /*
   * =================================================================
   * ⬆️ FIN DE CÓDIGO NUEVO ⬆️
   * =================================================================
   */

  /**
   * (HELPER) Calcula el tiempo restante (Sin cambios)
   */
  async calcularTiempoDesocupacion(mecanicoId) {
    // Buscamos TODAS las sesiones activas o pendientes
    const sesiones = await SesionTrabajo.find({
      mecanico_id: mecanicoId,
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
   * =================================================================
   * ⬇️ INICIO DE CÓDIGO MODIFICADO (PASO 3.4) ⬇️
   * =================================================================
   *
   * Explicación:
   * 1. La función ahora acepta 'cargaTotalPendiente'.
   * 2. La penalización (punto 1) ahora usa 'cargaTotalPendiente'
   *   en lugar de 'mecanico.carga_actual'.
   */
  /**
   * (HELPER) Calcula la puntuación
   */
  calcularPuntuacion(
    mecanico,
    tiempoDesocupacion,
    minCargaHistorica,
    cargaTotalPendiente
  ) {
    let puntuacion = 10;
    const estado = mecanico.estado?.trim().toLowerCase();

    // 1. Penalización por Carga TOTAL (Actual + Programada)
    // (Solo penalizar si NO está en pausa)
    if (estado !== "en_pausa") {
      // ¡AQUÍ ESTÁ EL CAMBIO!
      puntuacion -= cargaTotalPendiente * 2;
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
  /*
   * =================================================================
   * ⬆️ FIN DE CÓDIGO MODIFICADO ⬆️
   * =================================================================
   */
}

// Exportamos una única instancia del servicio
export default new MotorSugerenciaService();
