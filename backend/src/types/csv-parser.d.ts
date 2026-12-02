declare module 'csv-parser' {
  import type { Transform } from 'node:stream';

  interface CsvParserOptions {
    mapHeaders?: (args: { header: string; index: number }) => string | null;
    skipComments?: boolean | string;
  }

  function csv(options?: CsvParserOptions): Transform;
  export default csv;
}
