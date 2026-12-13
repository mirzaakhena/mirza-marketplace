/**
 * What an id inside a `(:<id>)` reference looks like, so `read` can tell a reference from a word in parentheses: 6 characters from this 32-character
 * alphabet (digits and capitals without I, L, O, U). The labels, their ids and the tool that makes ids belong to agent-tickets (`agt labels`).
 */
export const ID_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
export const ID_LENGTH = 6;
