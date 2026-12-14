/** One plain sentence per explanation_key for the cpu simulator. */
export const explain: Record<string, string> = {
  'cpu.fetch':
    'The program counter addresses the ROM and loads the 16-bit instruction word into the instruction register.',
  'cpu.decode':
    'The instruction is split into opcode, destination register and source fields; bus A and bus B carry the operand values.',
  'cpu.execute.alu':
    'The ALU combines bus A and bus B and writes the result through bus C to the destination register.',
  'cpu.execute.movi':
    'The 4-bit immediate value is loaded directly into the destination register via bus C.',
  'cpu.execute.load':
    'The RAM is addressed and the data value is read through bus C into the destination register.',
  'cpu.execute.store':
    'The source register value travels via bus A to the RAM address, writing one 4-bit word.',
  'cpu.execute.branch':
    'The PC is loaded with the target address unconditionally.',
  'cpu.execute.branchc':
    'The condition flags are tested; the PC is updated to the target address only if the condition holds.',
  'cpu.halt':
    'Execution stops. The HALT opcode (1111) or the end of the ROM prevents the PC from advancing.',
};
