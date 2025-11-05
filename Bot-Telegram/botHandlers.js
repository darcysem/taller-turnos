// Bot-Telegram/botHandlers.js
import bot from "./bot.js";
import { Mecanico } from "../models/Mecanico.js";
import { SesionTrabajo } from "../models/SesionTrabajo.js";
import mongoose from "mongoose";

// --- Autorización  ---
const authMiddleware = async (ctx, next) => {
  // (Tu código de middleware existente - Sin cambios)
  const telegramId = String(ctx.from.id);
  const mensaje = ctx.message?.text || "";
  if (
    mensaje.startsWith("/start") ||
    mensaje.startsWith("/vincular") ||
    mensaje.startsWith("/help")
  ) {
    return next();
  }
  const mecanico = await Mecanico.findOne({ telegramId: telegramId });
  if (!mecanico) {
    console.warn(`Intento de acceso bloqueado para Telegram ID: ${telegramId}`);
    return ctx.reply(
      "❌ No estás autorizado para usar este comando. Por favor, vincula tu cuenta primero usando /vincular <cedula>"
    );
  }
  ctx.mecanico = mecanico;
  return next();
};
bot.use(authMiddleware);
console.log("✅ Middleware de autenticación (vigilante) cargado.");

// --- Comandos para el chat
// (Comandos /start, /help, /vincular)
bot.start((ctx) => {
  const nombre = ctx.from.first_name || "Mecánico";
  const chatId = ctx.from.id;
  const mensaje = `
¡Hola ${nombre}! 👋 Soy el Asistente del Taller.

Tu ID de chat de Telegram es: \`${chatId}\`
(No compartas este ID)

Para conectar esta cuenta con tu perfil de mecánico, por favor usa el comando:
\`/vincular <tu_numero_de_cedula>\`

Ejemplo: \`/vincular 11111\`
 `;
  ctx.replyWithMarkdown(mensaje);
});

bot.help((ctx) => {
  ctx.reply(
    "Usa /start para ver tu ID y /vincular <cedula> para conectar tu cuenta."
  );
});

bot.command("vincular", async (ctx) => {
  
  const telegramId = ctx.from.id;
  const nombreTelegram = ctx.from.first_name;
  const parts = ctx.message.text.split(" ");
  const cedula = parts[1];
  if (!cedula) {
    return ctx.reply(
      "❌ Por favor, envía tu cédula junto al comando. Ejemplo: /vincular 123456"
    );
  }
  try {
    const yaVinculado = await Mecanico.findOne({
      telegramId: String(telegramId),
    });
    if (yaVinculado) {
      return ctx.reply(
        `❌ Error: Tu cuenta de Telegram ya está vinculada al mecánico: ${yaVinculado.nombre}.`
      );
    }
    const mecanico = await Mecanico.findOne({ cedula: cedula });
    if (!mecanico) {
      return ctx.reply(
        `❌ Error: No se encontró ningún mecánico con la cédula ${cedula}. Verifica el número.`
      );
    }
    mecanico.telegramId = String(telegramId);
    await mecanico.save();
    ctx.reply(
      `✅ ¡Éxito! Tu cuenta de Telegram (${nombreTelegram}) ha sido vinculada al mecánico: ${mecanico.nombre}.`
    );
  } catch (error) {
    console.error("Error al vincular:", error);
    if (error.code === 11000) {
      return ctx.reply(
        "❌ Error: Ese mecánico ya está vinculado a otra cuenta de Telegram."
      );
    }
    ctx.reply(
      "Hubo un error en el servidor. Por favor, contacta al administrador."
    );
  }
});

// --- Comandos Privados (Solo para mecánicos vinculados) ---

// Comando /yo
bot.command("yo", (ctx) => {
  // (Tu código existente - Sin cambios)
  const mecanico = ctx.mecanico;
  const mensaje = `
Eres el mecánico: *${mecanico.nombre}*
Especialidad: *${mecanico.especialidad}*
Estado: *${mecanico.estado}*
Carga Actual: *${mecanico.carga_actual}*
 `;
  ctx.replyWithMarkdown(mensaje);
});

// Comando /misturnos
bot.command("misturnos", async (ctx) => {
  // (Tu código existente - Sin cambios)
  const mecanicoId = ctx.mecanico._id;
  try {
    const sesiones = await SesionTrabajo.find({
      mecanico_id: mecanicoId,
      estado: { $in: ["asignada", "iniciada", "en_pausa"] },
    })
      .populate("ticket_id")
      .sort({ createdAt: 1 });

    if (sesiones.length === 0) {
      return ctx.reply("No tienes sesiones asignadas. ¡Estás libre!");
    }
    await ctx.reply(`Tienes ${sesiones.length} sesión(es) activa(s):`);

    for (const sesion of sesiones) {
      const ticket = sesion.ticket_id;
      if (!ticket) {
        console.error(`Error: La sesión ${sesion._id} no tiene ticket válido.`);
        continue;
      }
      const { mensaje, botones } = await generarMensajeTurno(sesion, ticket);
      await ctx.replyWithMarkdown(mensaje, {
        reply_markup: {
          inline_keyboard: botones,
        },
      });
    }
  } catch (error) {
    console.error("Error en /misturnos:", error);
    ctx.reply("Hubo un error al recuperar tus turnos.");
  }
});



// ---  BOTONES  ---

/**
 * Función genérica para encontrar la sesión y el ticket
 */
async function getSesionYTicket(ctx, sesionId, estadoEsperado) {
  const sesion = await SesionTrabajo.findOne({
    _id: sesionId,
    mecanico_id: ctx.mecanico._id,
    estado: estadoEsperado,
  }).populate("ticket_id");

  if (!sesion) {
    await ctx.answerCbQuery({
      text: "Error: El turno ya no está en ese estado.",
      show_alert: true,
    });
    return { sesion: null, ticket: null };
  }
  return { sesion, ticket: sesion.ticket_id };
}

/**
 * Escucha la acción 'iniciar:<id>'
 */
bot.action(/^iniciar:(.+)/, async (ctx) => {
  const sesionId = ctx.match[1];
  try {
    const { sesion, ticket } = await getSesionYTicket(
      ctx,
      sesionId,
      "asignada"
    );
    if (!sesion) return;

    // LÓGICA DE NEGOCIO (del modelo SesionTrabajo)
    await sesion.iniciar();

    // Actualizamos el mensaje
    const { mensaje, botones } = await generarMensajeTurno(sesion, ticket);
    await ctx.editMessageText(mensaje, {
      parse_mode: "Markdown",
      reply_markup: { inline_keyboard: botones },
    });
    await ctx.answerCbQuery("Turno iniciado");
  } catch (error) {
    console.error("Error en accion iniciar:", error);
    await ctx.answerCbQuery(error.message || "Error al iniciar", true);
  }
});

/**
 * Escucha la acción 'finalizar:<id>'
 */
bot.action(/^finalizar:(.+)/, async (ctx) => {
  const sesionId = ctx.match[1];
  try {
    const { sesion, ticket } = await getSesionYTicket(
      ctx,
      sesionId,
      "iniciada"
    );
    if (!sesion) return;

   
    await sesion.finalizar();

    // Actualizamos el mensaje (borramos los botones)
    await ctx.editMessageText(
      ctx.callbackQuery.message.text + "\n\n*--- FINALIZADO ---*",
      { parse_mode: "Markdown" }
    );
    await ctx.answerCbQuery("Turno Finalizado");
  } catch (error) {
    console.error("Error en accion finalizar:", error);
    await ctx.answerCbQuery(error.message || "Error al finalizar", true);
  }
});

/**
 * Escucha la acción 'reanudar:<id>'
 */
bot.action(/^reanudar:(.+)/, async (ctx) => {
  const sesionId = ctx.match[1];
  try {
    const { sesion, ticket } = await getSesionYTicket(
      ctx,
      sesionId,
      "en_pausa"
    );
    if (!sesion) return;

    
    await sesion.reanudar();

    // Actualizamos el mensaje
    const { mensaje, botones } = await generarMensajeTurno(sesion, ticket);
    await ctx.editMessageText(mensaje, {
      parse_mode: "Markdown",
      reply_markup: { inline_keyboard: botones },
    });
    await ctx.answerCbQuery("Turno reanudado");
  } catch (error) {
    console.error("Error en accion reanudar:", error);
    await ctx.answerCbQuery(error.message || "Error al reanudar", true);
  }
});


bot.action(/^pausar:(.+)/, async (ctx) => {
  const sesionId = ctx.match[1]; // Obtenemos el ID del turno

  // 1. Quitar el mensaje de cargando... del botón
  await ctx.answerCbQuery();

  // 2. Entrar a la Escena de Pausa ('pausa-scene')

  ctx.scene.enter("pausa-scene", {
    sesionId: sesionId,
    mecanicoId: ctx.mecanico._id,
  });
});


export async function generarMensajeTurno(sesion, ticket) {
  let estadoTexto = "⚪ Asignada";
  let inicioTexto = "(Pendiente por iniciar)";

  if (sesion.estado === "iniciada") {
    estadoTexto = "▶️ Iniciada";
    inicioTexto = new Date(sesion.inicio).toLocaleString("es-CO");
  }
  if (sesion.estado === "en_pausa") {
    estadoTexto = "⏸️ En Pausa";
    inicioTexto = new Date(sesion.inicio).toLocaleString("es-CO");
  }

  const mensaje = `
*Turno:* ${ticket.cliente_placa} (${estadoTexto})
*Cliente:* ${ticket.cliente_nombre}
*Motivo:* ${ticket.motivo_servicio || "No especificado"}
*Inicio:* ${inicioTexto}
s`;

  // Creamos los botones
  const botones = [];
  if (sesion.estado === "asignada") {
    botones.push([
      { text: "▶️ Iniciar Turno", callback_data: `iniciar:${sesion._id}` },
    ]);
  } else if (sesion.estado === "iniciada") {
    botones.push([
      { text: "✅ Finalizar Turno", callback_data: `finalizar:${sesion._id}` },
      { text: "⏸️ Pausar Turno", callback_data: `pausar:${sesion._id}` },
    ]);
  } else if (sesion.estado === "en_pausa") {
    botones.push([
      { text: "▶️ Reanudar Turno", callback_data: `reanudar:${sesion._id}` },
    ]);
  }

  return { mensaje, botones };
}



console.log(
  "✅ Manejadores de comandos (/start, /help, /vincular, /yo, /misturnos) y acciones (botones) cargados."
);
