// controllers/mecanicoController.js
import { Mecanico } from "../models/Mecanico.js";

// Listar mecánicos
export const listarMecanicos = async (req, res, next) => {
  try {
    const mecanicos = await Mecanico.find();
    if (req.path === "/") {
      req.mecanicos = mecanicos;
      return next();
    }
    res.render("mecanicos", { mecanicos });
  } catch (error) {
    console.error("Error al listar mecánicos:", error);
    res.status(500).send("Error al listar mecánicos");
  }
};

// Cambiar estado de un mecánico
export const cambiarEstado = async (req, res) => {
  try {
    const { nombre, estado, comentario } = req.body;
    await Mecanico.findOneAndUpdate({ nombre }, { estado, comentario });
    res.redirect("/mecanicos");
  } catch (error) {
    console.error("Error al cambiar estado:", error);
    res.status(500).send("Error al cambiar estado del mecánico");
  }
};
