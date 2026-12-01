import { env } from './config/env';
import { app } from './app';

const server = app.listen(env.PORT, '0.0.0.0', () => {
    console.log(`Сервер запущено на http://0.0.0.0:${env.PORT}`);
});

let isShuttingDown = false;

function shutdown(signal: NodeJS.Signals) {
    if (isShuttingDown) {
        return;
    }
    isShuttingDown = true;

    console.log(`Отримано сигнал ${signal}. Завершення роботи сервера...`);

    const forceExitTimer = setTimeout(() => {
        console.error('Примусове завершення роботи сервера через таймаут.');
        process.exit(1);
    }, 10_000);
    forceExitTimer.unref();

    server.close((err) => {
        clearTimeout(forceExitTimer);
        if (err) {
            console.error('Помилка під час закриття HTTP-сервера:', err);
            process.exit(1);
        }
        console.log('HTTP-сервер коректно зупинено.');
        process.exit(0);
    });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
