import mongoose from "mongoose";
// Importamos los modelos necesarios para actualizar sus estados
import { Mecanico } from "./Mecanico.js";
import { Ticket } from "./Ticket.js";

// Schema de Pausas (incrustado)
const pausaSchema = new mongoose.Schema(
  {
    inicio_pausa: { type: Date, default: Date.now },
    fin_pausa: { type: Date },
    tipo: {
      type: String,
      enum: [
        "falta_repuesto",
        "falta_herramienta",
        "descanso",
        "motivo_personal",
        "falla_tecnica",
        "otro",
      ],
      required: true,
    },
    motivo: { type: String, required: true },
  },
  { _id: true, timestamps: true }
);


const sesionTrabajoSchema = new mongoose.Schema(
  {
    ticket_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Ticket",
      required: true,
      index: true,
    },
    mecanico_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Mecanico",
      required: true,
      index: true,
    },
    inicio: { type: Date }, // <-- ELIMINADO 'default: Date.now'
    fin: { type: Date },
    estado: {
      type: String,
      // 'asignada' = En la cola del mecánico, no iniciada.
      enum: ["asignada", "iniciada", "en_pausa", "finalizada"],
      default: "asignada", // <-- CAMBIADO de 'iniciada'
    },
    tiempo_estimado_min: { type: Number, default: 25 },
    extensiones: [
      {
        minutos_agregados: { type: Number, required: true },
        motivo: { type: String, required: true },
        fecha: { type: Date, default: Date.now },
      },
    ],
    pausas: [pausaSchema],
  },
  { timestamps: true }
);


// --- Métodos de Lógica de Negocio ---


sesionTrabajoSchema.methods.iniciar = async function () {
  if (this.estado === "asignada") {
    this.estado = "iniciada";
    this.inicio = new Date(); // <-- ¡EL TIEMPO EMPIEZA AQUÍ!

    // Actualizamos el ticket (esto es atómico, está bien)
    await Ticket.findByIdAndUpdate(this.ticket_id, { estado: "en_progreso" });
    return this.save(); // Guarda esta sesión
  }
  throw new Error("La sesión solo se puede iniciar si está 'asignada'.");
};


sesionTrabajoSchema.methods.pausar = async function (tipo, motivo) {
  if (this.estado === "iniciada") {
    this.estado = "en_pausa";
    this.pausas.push({
      tipo: tipo,
      motivo: motivo,
      inicio_pausa: new Date(),
    });

    await Ticket.findByIdAndUpdate(this.ticket_id, { estado: "pausado" });
    return this.save();
  }
  throw new Error("La sesión no se puede pausar si no está iniciada.");
};

sesionTrabajoSchema.methods.reanudar = async function () {
  if (this.estado === "en_pausa") {
    this.estado = "iniciada";

    const pausaActiva = this.pausas.find((p) => !p.fin_pausa);
    if (pausaActiva) {
      pausaActiva.fin_pausa = new Date();
    }

    await Ticket.findByIdAndUpdate(this.ticket_id, { estado: "en_progreso" });
    return this.save();
  }
  throw new Error("La sesión no se puede reanudar si no está en pausa.");
};

// (Sin cambios - Paso 8.2)
sesionTrabajoSchema.methods.finalizar = async function () {
  if (this.estado === "finalizada") {
    throw new Error("Esta sesión ya estaba finalizada.");
  }

  this.estado = "finalizada";
  this.fin = new Date();

  await Ticket.findByIdAndUpdate(this.ticket_id, { estado: "finalizado" });

  try {
    const mecanico = await Mecanico.findById(this.mecanico_id);
    if (mecanico) {
      mecanico.decrementarCarga(); // Carga Instantánea
      mecanico.carga_historica_periodo += 1; // Carga de Equilibrio
      await mecanico.save();
    }
  } catch (error) {
    console.error(
      `Error al actualizar carga del mecánico ${this.mecanico_id}`,
      error
    );
  }

  return this.save();
};

// (Sin cambios)
sesionTrabajoSchema.methods.extender = async function (
  minutosExtra,
  motivo
) {
  if (this.estado === "finalizada") {
    throw new Error("No se puede extender una sesión finalizada.");
  }

  const minutosValidos = Math.max(0, parseInt(minutosExtra) || 0);

  if (minutosValidos > 0) {
    this.tiempo_estimado_min += minutosValidos;
    this.extensiones.push({
      minutos_agregados: minutosValidos,
      motivo: motivo,
      fecha: new Date(),
    });

    return this.save();
  }
  throw new Error("Los minutos a extender deben ser un número positivo.");
};

export const SesionTrabajo = mongoose.model(
  "SesionTrabajo",
  sesionTrabajoSchema
);
