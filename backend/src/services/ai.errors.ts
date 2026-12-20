export class AiServiceError extends Error {
    public readonly statusCode: number;

    constructor(message: string, statusCode = 502, options?: ErrorOptions) {
        super(message, options);
        this.name = 'AiServiceError';
        this.statusCode = statusCode;
    }
}
