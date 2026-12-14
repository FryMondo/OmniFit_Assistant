export interface SpeechRecognitionAlternativeLike {
    transcript: string;
    confidence?: number;
}

export interface SpeechRecognitionResultLike {
    readonly length: number;
    readonly isFinal?: boolean;
    [index: number]: SpeechRecognitionAlternativeLike;
}

export interface SpeechRecognitionResultListLike {
    readonly length: number;
    [index: number]: SpeechRecognitionResultLike;
}

export interface SpeechRecognitionEventLike {
    readonly resultIndex: number;
    readonly results: SpeechRecognitionResultListLike;
}

export interface SpeechRecognitionInstance {
    continuous: boolean;
    interimResults: boolean;
    lang: string;
    onresult: ((event: SpeechRecognitionEventLike) => void) | null;
    onerror: ((event: Event) => void) | null;
    start: () => void;
    stop: () => void;
}

export type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

export interface WindowWithSpeechRecognition extends Window {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
}

export const getSpeechRecognitionConstructor = (): SpeechRecognitionConstructor | undefined => {
    const speechWindow = window as WindowWithSpeechRecognition;
    return speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;
};
