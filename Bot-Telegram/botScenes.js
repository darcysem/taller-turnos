// Bot-Telegram/botScenes.js
import { Scenes } from "telegraf";
import { SesionTrabajo } from "../models/SesionTrabajo.js";

export const pausaScene = new Scenes.BaseScene("pausa-scene");

// --- PASO 1: (Entrada) Cuando el mecánico ENTRA a la escena ---
pausaScene.enter(async (ctx) => {
  
  const { sesionId, mecanicoId } = ctx.scene.state;

  // Guardamos ambos IDs en la memoria de la escena
  ctx.scene.session.sesionId = sesionId;
  ctx.scene.session.mecanicoId = mecanicoId; // <-- CORRECCIÓN
 

  // Creamos los botones de "Tipo de Pausa" (Sin cambios)
  const botones = [
    [{ text: "Falta Repuesto", callback_data: "pausa_tipo:falta_repuesto" }],
    [
      {
        text: "Falta Herramienta",
        callback_data: "pausa_tipo:falta_herramienta",
      },
    ],
    [{ text: "Descanso", callback_data: "pausa_tipo:descanso" }],
    [{ text: "Motivo Personal", callback_data: "pausa_tipo:motivo_personal" }],
    [{ text: "Otro", callback_data: "pausa_tipo:otro" }],
    [{ text: "❌ Cancelar", callback_data: "pausa_cancelar" }],
  ];

  await ctx.reply(
    "⏸️ Pausar Turno. \n\n*Paso 1: Selecciona el TIPO de pausa:*",
    {
      parse_mode: "Markdown",
      reply_markup: { inline_keyboard: botones },
    }
  );
});

// --- PASO 2: (Acción) Cuando el mecánico presiona un TIPO ---
pausaScene.action(/^pausa_tipo:(.+)/, async (ctx) => {
  // (Sin cambios)
  const tipoPausa = ctx.match[1];
  ctx.scene.session.tipoPausa = tipoPausa;

  await ctx.answerCbQuery();
  await ctx.editMessageText("Tipo seleccionado: " + tipoPausa);

  await ctx.reply("*Paso 2: Escribe un breve MOTIVO para la pausa:*", {
    parse_mode: "Markdown",
    reply_markup: {
      inline_keyboard: [
        [{ text: "❌ Cancelar", callback_data: "pausa_cancelar" }],
      ],
    },
  });
});

// --- PASO 3: (Texto) Cuando el mecánico escribe el MOTIVO ---
pausaScene.on("text", async (ctx) => {
  const motivo = ctx.message.text;

 

  // Recuperamos los datos de la memoria de la escena
  const { sesionId, tipoPausa, mecanicoId } = ctx.scene.session;

  // const mecanico = ctx.mecanico; // <-- ESTA ERA LA LÍNEA DEL BUG (ELIMINADA)

  if (!motivo || !tipoPausa || !sesionId || !mecanicoId) {
    await ctx.reply(
      "Error de sesión. Por favor, cancela y vuelve a intentarlo."
    );
    return ctx.scene.leave();
  }

  try {
    // ¡EJECUTAMOS LA LÓGICA DE NEGOCIO!
    // Usamos el 'mecanicoId' de la sesión para la seguridad
    const sesion = await SesionTrabajo.findOne({
      _id: sesionId,
      mecanico_id: mecanicoId, // <-- AHORA 'mecanicoId' SÍ ESTÁ DEFINIDO
    });

    
    if (!sesion) {
      await ctx.reply("Error: No se encontró la sesión.");
      return ctx.scene.leave();
    }

    // Llamamos al método del modelo (el mismo que usa tu web)
    await sesion.pausar(tipoPausa, motivo);

    await ctx.reply(
      `✅ Turno pausado. \nTipo: ${tipoPausa} \nMotivo: ${motivo}`
    );

    return ctx.scene.leave();
  } catch (error) {
    console.error("Error al pausar en escena:", error);
    await ctx.reply("Error al guardar la pausa.");
    return ctx.scene.leave();
  }
});

// --- Manejador de Cancelación ---
pausaScene.action("pausa_cancelar", async (ctx) => {
  // (Sin cambios)
  await ctx.answerCbQuery();
  await ctx.editMessageText("Acción cancelada.");
  return ctx.scene.leave();
});

// (Mensaje por si el usuario no presiona un botón)
pausaScene.on("message", (ctx) => {
  // (Sin cambios)
  ctx.reply("Por favor, usa los botones o escribe el motivo.");
});
