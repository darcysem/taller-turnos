import cron from "node-cron";
import mongoose from "mongoose";
import { Ticket } from "../models/Ticket.js";
import { Mecanico } from "../models/Mecanico.js";
import { SesionTrabajo } from "../models/SesionTrabajo.js";
import ColaService from "./ColaService.js"; // Asegúrate que la ruta sea correcta

//Importamos Bot

import BotService from "../Bot-Telegram/botService.js";


const activarTicketsProgramados = async () => {
  console.log("[CronJob] Iniciando activación de tickets programados...");

  // 1. Definir "Hoy" (al inicio del día)
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);

  // 2. Buscar tickets 'Programado' cuya fecha de reserva es hoy o anterior
  // (Usamos $lte (menor o igual) para capturar tickets de días pasados si el servidor estuvo apagado)
  const ticketsParaActivar = await Ticket.find({
    estado: "Programado",
    fecha_reserva: { $lte: hoy },
  });

  if (ticketsParaActivar.length === 0) {
    console.log("[CronJob] No hay tickets programados para activar hoy.");
    return;
  }

  console.log(
    `[CronJob] Se encontraron ${ticketsParaActivar.length} tickets para activar.`
  );

  // 3. Procesar cada ticket
  for (const ticket of ticketsParaActivar) {
    // CASO 1: El ticket NO tiene mecánico asignado (va a Cola General)
    if (!ticket.mecanico_id) {
      try {
        ticket.estado = "en_cola";
        await ticket.save();
        // Usamos tu ColaService para meterlo en la cola FIFO
        await ColaService.agregarTicket(ticket._id);
        console.log(
          `[CronJob] Ticket ${ticket._id} activado y enviado a 'en_cola' general.`
        );
      } catch (err) {
        console.error(
          `[CronJob] Error al activar ticket ${ticket._id} (a en_cola):`,
          err.message
        );
      }
      continue; // Pasa al siguiente ticket
    }

    // CASO 2: El ticket SÍ tiene mecánico asignado (va a 'asignado')
    // Esto debe ser transaccional, ya que afecta al Mecánico y crea una Sesion.
    const session = await mongoose.startSession();

    let sesionCreada = null;

    try {
      await session.withTransaction(async () => {
        const mecanico = await Mecanico.findById(ticket.mecanico_id).session(
          session
        );

        // ¿Qué pasa si el mecánico está 'ausente' el día de la cita?
        // Lo liberamos a la cola general para que lo tome otro.
        if (!mecanico || mecanico.estado === "ausente") {
          console.log(
            `[CronJob] Mecánico ${ticket.mecanico_id} ausente. Liberando ticket ${ticket._id} a cola general.`
          );
          ticket.estado = "en_cola";
          ticket.mecanico_id = null; // Liberamos el ticket del mecánico
          await ticket.save({ session });
          await ColaService.agregarTicket(ticket._id); // (Asumo que no usa session)
        } else {
          // El mecánico está disponible: Asignación normal
          ticket.estado = "asignado";
          ticket.fecha_asignacion = new Date();
          await ticket.save({ session });

          // Incrementamos carga_actual del mecánico
          mecanico.incrementarCarga();
          await mecanico.save({ session });

          // Creamos la SesionTrabajo (con estado 'asignada' por defecto)
          const sesionTrabajo = new SesionTrabajo({
            ticket_id: ticket._id,
            mecanico_id: mecanico._id,
            estado: "asignada",
          });
          await sesionTrabajo.save({ session });
          console.log(
            `[CronJob] Ticket ${ticket._id} activado y 'asignado' a ${mecanico.nombre}.`
          );

          sesionCreada = new SesionTrabajo({
            ticket_id: ticket._id,
            mecanico_id: mecanico.id,
            estado: "asignada",
          });

          await sesionCreada.save({ session });
        }
      }); // Fin de la transacción

      if (sesionCreada) {
        console.log(
          `[CronJob] Ticket ${ticket._id} activado y 'asignado' a ${sesionCreada.mecanico_id}.`
        );
        BotService.notificarAsignacion(
          sesionCreada.mecanico_id,
          sesionCreada,
          ticket
        );
      }
    } catch (err) {
      console.error(
        `[CronJob] Error transaccional al activar ticket ${ticket._id} (asignado):`,
        err.message
      );
    } finally {
      await session.endSession();
    }
  } // Fin del bucle for
};

/**
 * Exportamos la función que inicia el schedule (horario).
 */
export const iniciarCronJobs = () => {
  // Se ejecuta todos los días a las 6:00 AM (hora de Colombia).
  // Formato: (minuto hora dia-mes mes dia-semana)
  cron.schedule("0 6 * * *", activarTicketsProgramados, {
    timezone: "America/Bogota",
  });

  console.log(
    "✅ Servicio de Cron (Despertador) iniciado. Se ejecutará a las 6:00 AM."
  );

  // (Opcional) Ejecutar una vez al inicio para pruebas:
  // activarTicketsProgramados();
};
