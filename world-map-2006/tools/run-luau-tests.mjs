// Тестовый харнесс: запускает чистую Luau-логику вне Roblox (Luau в WASM,
// пакет @luau-rs/luau) и проверяет синтаксис всех .lua файлов проекта.
// Использование:  npm install   (один раз)
//                 npm test
// В Roblox Studio тесты не нужны: серверный Main печатает проверку карты в Output.

import { LuaWorker } from "@luau-rs/luau/worker";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function resolveModuleFile(specifier, from) {
	let fromDir = "";
	if (from && from !== "entry") {
		fromDir = path.posix.dirname(from);
		if (fromDir === ".") fromDir = "";
	}
	let rel = specifier;
	if (rel.startsWith("./")) rel = rel.slice(2);
	const modPath = path.posix.normalize(fromDir ? `${fromDir}/${rel}` : rel);
	const file = path.join(root, modPath + ".lua");
	if (!fs.existsSync(file)) return null;
	return { name: modPath, source: fs.readFileSync(file, "utf8") };
}

const lua = new LuaWorker({
	resolveModule: async (specifier, context) => resolveModuleFile(specifier, context.from),
});
lua.addEventListener("print", (event) => console.log(event.text));

let failed = false;

// 1) Проверка синтаксиса всех файлов src/**/*.lua через компилятор Luau.
function collectLuaFiles(dir) {
	const out = [];
	for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
		const full = path.join(dir, entry.name);
		if (entry.isDirectory()) out.push(...collectLuaFiles(full));
		else if (entry.name.endsWith(".lua") || entry.name.endsWith(".luau")) out.push(full);
	}
	return out;
}

const srcDir = path.join(root, "src");
const files = collectLuaFiles(srcDir).sort();
console.log(`Проверка синтаксиса: ${files.length} файлов`);
for (const file of files) {
	const source = fs.readFileSync(file, "utf8");
	let result;
	try {
		result = await lua.compile(source);
	} catch (e) {
		console.error(`  FAIL compile ${path.relative(root, file)}: ${e.message}`);
		failed = true;
		continue;
	}
	const ok = result && result.ok !== false && !result.error;
	if (!ok) {
		const err = result?.error;
		console.error(`  FAIL ${path.relative(root, file)}: ${err?.message ?? "unknown compile error"}`);
		failed = true;
	}
}

// 2) Тесты чистой логики (каждый модуль — отдельным запуском воркера,
// чтобы бюджет прерываний не суммировался между тестами).
// Модули предзагружаются одной пачкой: иначе резолвер воркера упирается
// в свой внутренний лимит на суммарном графе require нескольких сервисов.
function preloadModules(testName) {
	// Воркер принимает не больше 32 модулей: предзагружаем Shared + Server
	// и только текущий тест (раньше хватало всех, с этапами 8–9 — нет).
	const dirs = [
		path.join(root, "src", "Shared"),
		path.join(root, "src", "Server"),
	];
	const modules = [];
	for (const dir of dirs) {
		for (const file of collectLuaFiles(dir)) {
			if (file.endsWith("Main.server.lua")) continue; // рантайм, не чистый модуль
			modules.push({
				name: path.relative(root, file).replace(/\.lua$/, "").split(path.sep).join("/"),
				source: fs.readFileSync(file, "utf8"),
			});
		}
	}
	const testFile = path.join(root, "tests", testName + ".lua");
	modules.push({
		name: "tests/" + testName,
		source: fs.readFileSync(testFile, "utf8"),
	});
	return modules;
}
const testModules = ["MapGenTest", "TurnEconomyTest", "Stage3Test", "Stage4Test", "Stage5Test", "Stage6Test", "Stage7Test", "Stage8Test", "Stage9Test"];
for (const testName of testModules) {
	console.log(`\nТесты ${testName}:`);
	const entry = `
local T = require("./tests/${testName}")
local failures, stats = T.run()
for _, line in ipairs(stats) do print("  " .. line) end
return { failures = failures }
`;
	// Генерация карты — миллионы операций, поэтому бюджет воркера поднят
	// (в Roblox такого лимита нет, там есть только время кадра; клиент
	// генерирует карту с уступками task.wait, см. MapRenderer).
	const testResult = await lua.execute(entry, {
		entryName: "entry",
		modules: preloadModules(testName),
		interruptLimit: testName === "Stage9Test" ? 2_000_000_000 : 200_000_000,
		memoryLimitBytes: 536_870_912,
	});
	if (!testResult.ok) {
		console.error(`  FAIL запуск тестов: ${testResult.error?.message ?? "unknown error"}`);
		failed = true;
	} else {
		const failures = testResult.values[0]?.failures ?? [];
		if (!Array.isArray(failures) || failures.length === 0) {
			console.log("  Все проверки пройдены.");
		} else {
			for (const f of failures) console.error(`  FAIL ${f}`);
			failed = true;
		}
	}
}

// 3) Строгая типизация (--!strict) модулей чистой логики (Shared и серверные сервисы).
console.log("\nТипизация --!strict (Shared + Server):");
try {
	const { Analysis } = await import("@luau-rs/luau/analysis");
	const analysis = await Analysis.create({
		resolveModule: async (specifier, context) => resolveModuleFile(specifier, context.from),
	});
	const sharedNames = [];
	const strictFiles = [
		...collectLuaFiles(path.join(root, "src", "Shared")),
		// Чистые серверные модули; Main.server.lua — рантайм, в строгую проверку не входит.
		path.join(root, "src", "Server", "GameState.lua"),
		path.join(root, "src", "Server", "SupplyService.lua"),
		path.join(root, "src", "Server", "EconomyService.lua"),
		path.join(root, "src", "Server", "Validator.lua"),
		path.join(root, "src", "Server", "TurnService.lua"),
		path.join(root, "src", "Server", "BuildingService.lua"),
		path.join(root, "src", "Server", "ArmyService.lua"),
		path.join(root, "src", "Server", "CombatService.lua"),
		path.join(root, "src", "Server", "AIService.lua"),
		path.join(root, "src", "Server", "ProposalService.lua"),
		path.join(root, "src", "Server", "DiplomacyService.lua"),
		path.join(root, "src", "Server", "EventService.lua"),
		path.join(root, "src", "Server", "SaveService.lua"),
		path.join(root, "src", "Server", "WinService.lua"),
	];
	for (const file of strictFiles) {
		const name = path.relative(root, file).replace(/\.lua$/, "").split(path.sep).join("/");
		analysis.setModule(name, fs.readFileSync(file, "utf8"), "module");
		sharedNames.push(name);
	}
	analysis.setMode("strict");
	for (const entry of analysis.checkModules(sharedNames)) {
		const diagnostics = entry.result?.diagnostics ?? [];
		const errors = diagnostics.filter((d) => d.severity === "error");
		if (errors.length > 0) {
			failed = true;
			for (const d of errors) {
				console.error(
					`  FAIL ${entry.name}:${d.location.begin.line + 1}:${d.location.begin.column + 1} ${String(d.message).replace(/\n/g, " ").slice(0, 160)}`
				);
			}
		}
	}
	if (!failed) console.log(`  OK: ${sharedNames.length} модулей без ошибок типов`);
} catch (e) {
	console.error(`  FAIL типизация: ${e.message}`);
	failed = true;
}

lua.terminate();
console.log(failed ? "\nИТОГ: ЕСТЬ ПРОВАЛЫ" : "\nИТОГ: OK");
process.exit(failed ? 1 : 0);
