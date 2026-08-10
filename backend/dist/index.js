"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const dotenv_1 = __importDefault(require("dotenv"));
const client_1 = require("@prisma/client");
const adapter_pg_1 = require("@prisma/adapter-pg");
const pg_1 = require("pg");
dotenv_1.default.config();
const pool = new pg_1.Pool({
    connectionString: process.env.DATABASE_URL,
});
const adapter = new adapter_pg_1.PrismaPg(pool);
const prisma = new client_1.PrismaClient({ adapter });
const app = (0, express_1.default)();
const PORT = process.env.PORT || 3000;
app.use((0, cors_1.default)());
app.use(express_1.default.json());
app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', message: 'API funcionando correctamente' });
});
// ============ COURSES ============
app.get('/api/courses', async (req, res) => {
    try {
        const courses = await prisma.course.findMany({
            include: {
                sections: {
                    include: { schedules: true },
                },
            },
        });
        res.json(courses);
    }
    catch (error) {
        console.error('Error obteniendo cursos:', error);
        res.status(500).json({ error: 'Error obteniendo cursos' });
    }
});
app.post('/api/courses', async (req, res) => {
    try {
        const { name, code } = req.body;
        if (!name || !code) {
            return res.status(400).json({ error: 'Nombre y código son requeridos' });
        }
        const course = await prisma.course.create({
            data: { name, code },
            include: { sections: { include: { schedules: true } } },
        });
        res.status(201).json(course);
    }
    catch (error) {
        console.error('Error creando curso:', error);
        res.status(500).json({ error: 'Error creando curso' });
    }
});
app.delete('/api/courses/:id', async (req, res) => {
    try {
        const { id } = req.params;
        await prisma.course.delete({ where: { id } });
        res.json({ ok: true });
    }
    catch (error) {
        console.error('Error eliminando curso:', error);
        res.status(500).json({ error: 'Error eliminando curso' });
    }
});
// ============ SECTIONS ============
app.post('/api/courses/:courseId/sections', async (req, res) => {
    try {
        const { courseId } = req.params;
        const { code, professor, schedules } = req.body;
        if (!code || !professor) {
            return res.status(400).json({ error: 'Código y profesor son requeridos' });
        }
        const section = await prisma.section.create({
            data: {
                code,
                professor,
                courseId,
                schedules: schedules
                    ? {
                        create: schedules.map((s) => ({
                            dayOfWeek: s.dayOfWeek,
                            startTime: s.startTime,
                            endTime: s.endTime,
                        })),
                    }
                    : undefined,
            },
            include: { schedules: true },
        });
        res.status(201).json(section);
    }
    catch (error) {
        console.error('Error creando seccion:', error);
        res.status(500).json({ error: 'Error creando seccion' });
    }
});
app.delete('/api/sections/:id', async (req, res) => {
    try {
        const { id } = req.params;
        await prisma.section.delete({ where: { id } });
        res.json({ ok: true });
    }
    catch (error) {
        console.error('Error eliminando seccion:', error);
        res.status(500).json({ error: 'Error eliminando seccion' });
    }
});
// ============ SCHEDULES ============
app.post('/api/sections/:sectionId/schedules', async (req, res) => {
    try {
        const { sectionId } = req.params;
        const { dayOfWeek, startTime, endTime } = req.body;
        if (dayOfWeek == null || startTime == null || endTime == null) {
            return res.status(400).json({ error: 'dayOfWeek, startTime y endTime son requeridos' });
        }
        const schedule = await prisma.schedule.create({
            data: { dayOfWeek, startTime, endTime, sectionId },
        });
        res.status(201).json(schedule);
    }
    catch (error) {
        console.error('Error creando horario:', error);
        res.status(500).json({ error: 'Error creando horario' });
    }
});
app.delete('/api/schedules/:id', async (req, res) => {
    try {
        const { id } = req.params;
        await prisma.schedule.delete({ where: { id } });
        res.json({ ok: true });
    }
    catch (error) {
        console.error('Error eliminando horario:', error);
        res.status(500).json({ error: 'Error eliminando horario' });
    }
});
function schedulesConflict(a, b) {
    for (const sa of a) {
        for (const sb of b) {
            if (sa.dayOfWeek !== sb.dayOfWeek)
                continue;
            if (sa.startTime < sb.endTime && sb.startTime < sa.endTime) {
                return true;
            }
        }
    }
    return false;
}
function combinationConflicts(combination) {
    for (let i = 0; i < combination.length; i++) {
        for (let j = i + 1; j < combination.length; j++) {
            if (schedulesConflict(combination[i].section.schedules, combination[j].section.schedules)) {
                return true;
            }
        }
    }
    return false;
}
function generateCombinations(coursesSections, limit = 50) {
    const results = [];
    function backtrack(index, current) {
        if (results.length >= limit)
            return;
        if (index === coursesSections.length) {
            if (!combinationConflicts(current)) {
                results.push(current.map((c) => ({ ...c })));
            }
            return;
        }
        const courseEntry = coursesSections[index];
        for (const section of courseEntry.sections) {
            const candidate = {
                id: courseEntry.courseId,
                name: courseEntry.courseName,
                code: courseEntry.courseCode,
                section,
            };
            const tempCurrent = [...current, candidate];
            if (!combinationConflicts(tempCurrent)) {
                backtrack(index + 1, tempCurrent);
                if (results.length >= limit)
                    return;
            }
        }
    }
    backtrack(0, []);
    return results;
}
app.get('/api/combinations', async (req, res) => {
    try {
        const limitParam = Number(req.query.limit) || 50;
        const limit = Math.min(Math.max(limitParam, 1), 200);
        const courses = await prisma.course.findMany({
            include: {
                sections: { include: { schedules: true } },
            },
        });
        const coursesWithSections = courses
            .filter((c) => c.sections.length > 0)
            .map((c) => ({
            courseId: c.id,
            courseName: c.name,
            courseCode: c.code,
            sections: c.sections.map((s) => ({
                id: s.id,
                code: s.code,
                professor: s.professor,
                schedules: s.schedules.map((sch) => ({
                    dayOfWeek: sch.dayOfWeek,
                    startTime: sch.startTime,
                    endTime: sch.endTime,
                })),
            })),
        }));
        if (coursesWithSections.length === 0) {
            return res.json({ combinations: [], total: 0, message: 'No hay cursos con secciones registradas' });
        }
        const combinations = generateCombinations(coursesWithSections, limit);
        res.json({
            combinations,
            total: combinations.length,
            coursesConsidered: coursesWithSections.length,
        });
    }
    catch (error) {
        console.error('Error generando combinaciones:', error);
        res.status(500).json({ error: 'Error generando combinaciones' });
    }
});
app.listen(PORT, () => {
    console.log(`Servidor corriendo en http://localhost:${PORT}`);
});
//# sourceMappingURL=index.js.map