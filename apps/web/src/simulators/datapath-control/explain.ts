/** One plain sentence per explanation_key for the datapath-control domain. */
export const explain: Record<string, string> = {
  'dpc.start': 'Load the program counter and prepare for the first fetch cycle.',
  'dpc.fetch': 'Fetch: place the PC value on bus A, read the instruction from ROM onto bus B, and latch it into the instruction register.',
  'dpc.decode': 'Decode: the control unit decodes the opcode and generates control signals for register file, ALU, and memory access.',
  'dpc.execute': 'Execute: operands travel on buses A and B to the ALU, which performs the operation and drives the result onto bus C.',
  'dpc.writeback': 'Writeback: the ALU result on bus C is written to the destination register or memory location.',
  'dpc.pc_update': 'Program counter advances to the next instruction address (or branch target on a taken branch).',
  'dpc.hazard': 'Pipeline hazard: a data dependency stalls the pipeline until the producer retires its result.',
  'dpc.hardwired': 'Hardwired control: control signals are generated directly from opcode bits by combinational logic — fast but inflexible.',
  'dpc.microprogrammed': 'Microprogrammed control: each instruction is a sequence of micro-operations stored in a control ROM — flexible but slower.',
};
