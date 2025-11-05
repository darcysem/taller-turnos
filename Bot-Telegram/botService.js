// Bot-Telegram/botService.js
import bot from "./bot.js";
import { Mecanico } from "../models/Mecanico.js";
import { generarMensajeTurno } from "./botHandlers.js"; // Reusamos el helper que ya creamos

class BotService {
  /**
   * Envía una notificación de un nuevo turno asignado.
   * @param {string} mecanicoId - El ID del mecánico (de MongoDB).
   * @param {object} sesion - La SesionTrabajo que se acaba de crear/asignar.
   * @param {object} ticket - El Ticket asociado.
   */
  async notificarAsignacion(mecanicoId, sesion, ticket) {
    if (!mecanicoId || !sesion || !ticket) {
      console.warn("[BotService] Intento de notificar sin datos completos.");
      return;
    }

    try {
      // 1. Buscamos al mecánico para obtener su ID de Telegram
      const mecanico = await Mecanico.findById(mecanicoId);

      if (!mecanico || !mecanico.telegramId) {
        console.log(
          `[BotService] Mecánico ${
            mecanico?.nombre || mecanicoId
          } no tiene Telegram ID. No se puede notificar.`
        );
        return;
      }

      const telegramId = mecanico.telegramId;

      // 2. Preparamos el mensaje de notificación
      await bot.telegram.sendMessage(
        telegramId,
        "🔔 *¡Nuevo Turno Asignado!* 🔔",
        { parse_mode: "Markdown" }
      );

      // 3. Reutilizamos la función 'generarMensajeTurno' de botHandlers.js
      

      const { mensaje, botones } = await generarMensajeTurno(sesion, ticket);

      await bot.telegram.sendMessage(telegramId, mensaje, {
        parse_mode: "Markdown",
        reply_markup: {
          inline_keyboard: botones,
        },
      });

      console.log(
        `[BotService] Notificación de turno ${ticket.cliente_placa} enviada a ${mecanico.nombre}.`
      );
    } catch (error) {
      console.error(
        `[BotService] Error al notificar a ${mecanicoId}:`,
        error.message
      );
    }
  }
}

// Exportamos una única instancia
export default new BotService();
