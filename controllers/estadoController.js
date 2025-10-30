import { Estado } from "../models/Estado.js";

export const crearEstado = async (req, res) => {
  try {
    const { id_mecanico, estado, comentario } = req.body;

    const nuevo = new Estado({ id_mecanico, estado, comentario });
    await nuevo.save();

    res.status(201).json({ message: "✅ Estado creado", nuevo });
  } catch (error) {
    console.error("Error al crear estado:", error);
    res.status(500).json({ error: "❌ No se pudo crear el estado" });
  }
};

export const cerrarEstado = async (req, res) => {
  try {
    const { id_mecanico } = req.body;

    const actual = await Estado.findOne({ id_mecanico, hora_fin: null });
    if (!actual) {
      return res.status(404).json({ message: "⚠️ No hay estado abierto" });
    }

    actual.hora_fin = new Date();
    actual.duracion = (actual.hora_fin - actual.hora_inicio) / 60000;
    await actual.save();

    res.json({ message: "✅ Estado cerrado", actual });
  } catch (error) {
    console.error("Error al cerrar estado:", error);
    res.status(500).json({ error: "❌ No se pudo cerrar el estado" });
  }
};
