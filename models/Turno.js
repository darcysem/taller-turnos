import mongoose from "mongoose";

const turnoSchema = new mongoose.Schema({
  cliente: { type: String, required: true },
  mecanico: { type: String, required: true },
  fechaHora: { type: Date, required: true },
});

export const Turno = mongoose.model("Turno", turnoSchema);
