import assert from "node:assert/strict";
import { registerHooks } from "node:module";
registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL?.endsWith("/validation.ts") && ["./content", "./social", "./discovery"].includes(specifier)) {
      return next(specifier+".ts", context);
    }
    return next(specifier, context);
  },
});
const { defaultContent } = await import("../lib/content.ts");
const { productSchema } = await import("../lib/validation.ts");
const { productPath, discoveryRepo, isDiscoveryProduct } = await import("../lib/discovery.ts");
const product = defaultContent.products[0];
assert.equal(productPath(product), "/"+product.slug);
assert.equal(isDiscoveryProduct(product), false);
const project = {...product, slug:"example-project", communityCreator:"Example Creator", repository:"https://github.com/example-owner/example-project", license:"MIT", published:true, status:"released", releases:[{platform:product.platforms[0],version:"1.0",url:"https://example.org/download",architecture:"x64",requirements:"",notes:"",checksum:"",date:"2026-12-08"}]};
assert.equal(productPath(project), "/discovery/example-project");
assert.equal(discoveryRepo(project.repository),"example-owner/example-project");
assert.equal(productSchema.safeParse(project).success,true);
for(const repository of ["https://github.com.evil.example/owner/project","https://github.com/owner","https://github.com/owner/project/releases","http://github.com/owner/repo","https://github.com/owner/project?next=other"]) {
  assert.equal(productSchema.safeParse({...project, repository}).success,false);
}
assert.equal(productSchema.safeParse({...project, slug:"discovery"}).success,false);
assert.equal(productSchema.safeParse({...project, published:true,status:"concept",releases:[]}).success,false);
assert.equal(productSchema.safeParse({...project, releases:[]}).success,false);
console.log("Discovery validation, canonical path and original GitHub target checks passed.");
