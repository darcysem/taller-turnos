import mongoose from "mongoose";
import { Ticket } from "../models/Ticket.js";
// Necesitamos los modelos para la lógica de procesamiento automático
import { Mecanico } from "../models/Mecanico.js";
import { SesionTrabajo } from "../models/SesionTrabajo.js"; // <-- Import (está correcto)
import MotorSugerenciaService from "./MotorSugerenciaService.js";

// importamos al bot
import BotService from "../Bot-Telegram/botService.js";

class ColaService {
  constructor() {}

  async agregarTicket(ticketId, session = null) {
    return true;
  }
  async quitarTicketDeCola(ticketId, session = null) {
    return true;
  }

  async siguienteTicket() {
    const ticket = await Ticket.findOne({ estado: "en_cola" }).sort({
      createdAt: 1,
    }); // FIFO
    return ticket;
  }

  async posicionEnCola(ticketId) {
    const ticket = await Ticket.findById(ticketId).select("createdAt estado");
    if (!ticket || ticket.estado !== "en_cola") {
      return null;
    }
    const posicion = await Ticket.countDocuments({
      estado: "en_cola",
      createdAt: { $lt: ticket.createdAt },
    });
    return posicion + 1;
  }

  async longitudCola() {
    return Ticket.countDocuments({ estado: "en_cola" });
  }

  async procesarColaAutomaticamente() {
    try {
      

      // 1. ¿Hay tickets en cola? (Lógica FIFO existente)
      const longitud = await this.longitudCola();
      if (longitud === 0) {
        return; // No hay nada que procesar
      }

      // 2. ¿Hay mecánicos disponibles AHORA?
      const sugerencia =
        await MotorSugerenciaService.sugerirParaAsignacionInmediata();

      if (!sugerencia.mecanico) {
        return; // No hay mecánicos libres, no procesamos
      }

      const mecanicoId = sugerencia.mecanico._id;

      // 3. Iniciar la transacción
      const session = await mongoose.startSession();
      let ticketAsignado = null;
      let sesionCreada = null;

      try {
        // 4. Iniciar el "todo o nada"
        await session.withTransaction(async () => {
          // 5. Obtener y "bloquear" el siguiente ticket de la cola
          const ticket = await Ticket.findOneAndUpdate(
            { estado: "en_cola" },
            { $set: { estado: "asignado" } },
            {
              new: true,
              sort: { createdAt: 1 },
              session: session,
            }
          );

          if (!ticket) {
            return;
          }

          ticketAsignado = ticket;

          // 6. Encontrar al mecánico (usando la sesión)
          const mecanico = await Mecanico.findById(mecanicoId).session(session);
          if (!mecanico) {
            throw new Error("Mecánico sugerido no encontrado.");
          }

          
          // 7. Aplicar la lógica de negocio (usando la sesión)
          ticket.marcarAsignado(mecanicoId);
          mecanico.incrementarCarga();

          // Creamos UNA sola sesión y la guardamos en la variable externa
          sesionCreada = new SesionTrabajo({
            
            ticket_id: ticket._id,
            mecanico_id: mecanicoId,
            // estado: 'iniciada', // <-- Eliminado (usa default 'asignada')
          });

          // Guardamos la sesión (SOLO UNA VEZ)
          await sesionCreada.save({ session: session });

          

          await ticket.save({ session: session });
          await mecanico.save({ session: session });
        }); // Fin de withTransaction (COMMIT)

        // (Notificación - Sin cambios)
        if (ticketAsignado && sesionCreada) {
          console.log(
            `✅ Ticket ${ticketAsignado._id} asignado automáticamente desde cola.`
          );
          BotService.notificarAsignacion(
            mecanicoId,
            sesionCreada,
            ticketAsignado
          );
        }
      } catch (error) {
        console.error(
          "Error en transacción de cola automática:",
          error.message
        );
      } finally {
        await session.endSession();
      }
    } catch (error) {
      console.error("Error en procesamiento automático de cola:", error);
      D;
    }
  } // Fin de procesarColaAutomaticamente
}

// Exportamos una sola instancia del servicio
export default new ColaService();
