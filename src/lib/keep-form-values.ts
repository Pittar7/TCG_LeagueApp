import { startTransition, type FormEvent } from "react";

/**
 * Obsługa wysłania formularza bez czyszczenia pól.
 * React 19 po akcji formularza (form action) czyści pola niekontrolowane, więc przy błędzie
 * (np. zajęta nazwa) admin straciłby wpisane dane. Tu wysyłamy dane tak samo, ale bez resetu.
 * Użycie: <form onSubmit={keepFormValues(dispatch)}> zamiast <form action={dispatch}>.
 */
export function keepFormValues(dispatch: (formData: FormData) => void) {
  return (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const formData = new FormData(event.currentTarget, submitter);
    startTransition(() => dispatch(formData));
  };
}
