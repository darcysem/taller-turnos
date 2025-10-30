import express from "express";
import { crearEstado, cerrarEstado } from "../controllers/estadoController.js";

const router = express.Router();

// Ruta para verificar que el router funciona
router.get("/", (req, res) => {
  res.json({ mensaje: "Ruta de estados activa" });
});

router.post("/nuevo", crearEstado);
router.post("/cerrar", cerrarEstado);

export default router;
