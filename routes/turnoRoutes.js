import express from "express";
import { listarTurnos, registrarTurno } from "../controllers/turnoController.js";
import { listarMecanicos } from "../controllers/mecanicoController.js";

const router = express.Router();

// Vista principal (turnos)
router.get("/", listarMecanicos, listarTurnos);

// Guardar nuevo turno
router.post("/asignar", registrarTurno);

export default router;
