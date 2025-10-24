// routes/mecanicoRoutes.js
import express from "express";
import { listarMecanicos, cambiarEstado } from "../controllers/mecanicoController.js";

const router = express.Router();

router.get("/", listarMecanicos);
router.post("/estado", cambiarEstado);

export default router;
