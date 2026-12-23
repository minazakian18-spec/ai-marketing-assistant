// Has another page of the app been open in this tab? Then "close" can go back
// to it; otherwise Back would leave Mafix.
let pages = 0;
export const countPage = () => {
  pages++;
};
export const cameFromApp = () => pages > 1;
