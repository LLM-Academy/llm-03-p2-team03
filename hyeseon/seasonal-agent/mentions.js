// 요리 이름이 몇 개의 블로그 제목에 나왔는지 코드가 센다. 여기서 나온 값은 모두 '추정'이다.
const MIN_BLOGS = 3; // [가설] 이보다 적은 블로그에 나온 이름은 쓰지 않는다
// 다른 낱말의 앞부분으로 섞이는 경우
const NOT_DISH = { 굴전: ["굴전문", "굴전골"], 굴국: ["굴국수"] };

const squash = (s) => String(s).replace(/\s+/g, "");

// 같은 블로그의 글 여러 개는 하나로 센다
function blogOf(url) {
  try {
    const u = new URL(url);
    return /(blog\.naver\.com|brunch\.co\.kr|blog\.daum\.net)$/.test(u.hostname) ? `${u.hostname}/${u.pathname.split("/")[1]}` : u.hostname;
  } catch { return url; }
}

// names 중 긴 이름부터 세고 지운다. "굴국밥" 글이 "굴국"에 또 세이지 않게 한다
function countDishes(names, posts, ingredient) {
  const dishes = [...new Set(names.map(squash))].filter((n) => n.includes(ingredient) && n.length > ingredient.length)
    .sort((a, b) => b.length - a.length);
  const found = new Map(dishes.map((n) => [n, { name: n, blogs: new Set(), posts: [] }]));
  for (const p of posts) {
    let title = squash(p.title);
    for (const name of dishes) {
      for (const word of NOT_DISH[name] || []) title = title.split(word).join(" ");
      if (!title.includes(name)) continue;
      found.get(name).blogs.add(blogOf(p.url));
      found.get(name).posts.push(p);
      title = title.split(name).join(" ");
    }
  }
  return [...found.values()].map((d) => ({ name: d.name, blogs: d.blogs.size, posts: d.posts }))
    .sort((a, b) => b.blogs - a.blogs);
}

module.exports = { countDishes, blogOf, squash, MIN_BLOGS };
