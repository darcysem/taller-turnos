import mongoose from "mongoose";

const estadoSchema = new mongoose.Schema({
  id_mecanico: { type: mongoose.Schema.Types.ObjectId, ref: "Mecanico", required: true },
  estado: { type: String, enum: ["activo", "pausa", "finalizado"], required: true },
  comentario: { type: String },
  hora_inicio: { type: Date, default: Date.now },
  hora_fin: { type: Date },
  duracion: { type: Number } // minutos
});

export const Estado = mongoose.model("Estado", estadoSchema);
