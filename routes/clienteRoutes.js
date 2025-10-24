import express from "express";
import { mostrarFormulario, registrarCliente } from "../controllers/clienteController.js";

const router = express.Router();

router.get("/", mostrarFormulario);
router.post("/", registrarCliente);

export default router;
