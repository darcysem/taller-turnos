import mongoose from "mongoose";

const mecanicoSchema = new mongoose.Schema({
  nombre: { type: String, required: true },
  especialidad: { type: String, required: true },
  estado: { type: String, default: "Disponible" },
  comentario: { type: String },
});

export const Mecanico = mongoose.model("Mecanico", mecanicoSchema);
